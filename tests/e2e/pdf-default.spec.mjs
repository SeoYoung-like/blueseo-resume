// T029: 기본 PDF 회귀(FR-020~023, US4 AS2·AS5, SC-003·SC-004). 실제 빌드 사이트를 접두사로 서빙하고
// scripts/build-pdf.mjs(새 컨텍스트·폰트 대기·공개 URL 재작성)로 만든 PDF를 scripts/verify-pdf.mjs로 검사한다.
// 표준 출력물 `_site/resume.pdf`는 빌드 뒤 `npm run build-pdf` 계열 CLI로 만든다(quickstart). 여기서 만드는 PDF는 test-results 아래 임시 파일이다.
import { existsSync, readFileSync, writeFileSync, cpSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test, expect, siteDir, readResume, readProjects, expectedTitle, PUBLIC_BASE } from './support/site.mjs';
import { buildPdf } from '../../scripts/build-pdf.mjs';
import { verifyPdf } from '../../scripts/verify-pdf.mjs';
import { readPdf } from '../../scripts/pdf-read.mjs';
import { probeBrowser } from './support/storage-probe.mjs';

const squash = (s) => s.replace(/\s+/g, '');
const PREFIX_FIXTURES = [['sample-no-prefix', 1], ['sample-with-prefix', 1], ['real-project', 0]];

async function pdfFor(name, { sites, browser }, testInfo, file = `${name}.pdf`) {
  const out = testInfo.outputPath(file);
  const result = await buildPdf({ url: await sites(name), publicBase: PUBLIC_BASE, out, browser });
  expect(result.fontLoaded, '본문 글꼴 로드 후 PDF').toBe(true);
  return out;
}
const verifyAgainst = (name, pdf) => verifyPdf({ pdf, html: path.join(siteDir(name), 'index.html'), publicBase: PUBLIC_BASE });
/** 제목 텍스트(앞 10자, 공백 제거)가 시작하는 텍스트 조각의 쪽 번호와 기준선 y(pt). */
function locate(model, title) {
  const head = squash(title).slice(0, 10);
  for (const p of model.pages) {
    const item = p.items.find((it) => squash(it.str).startsWith(head));
    if (item) return { page: p.number, y: item.y };
  }
  return null;
}

test.describe('기본 PDF', () => {
  test('기본 사이트: 생성한 PDF가 FR-022 검증(A4·한글·본문·링크)을 통과하고 로컬 주소가 없다', async ({ sites, browser }, testInfo) => {
    const pdf = await pdfFor('default', { sites, browser }, testInfo);
    const r = await verifyAgainst('default', pdf);
    expect(r.failures).toEqual([]);
    const model = await readPdf(pdf);
    expect(model.pages.length).toBeGreaterThanOrEqual(1);
    expect(model.pages.flatMap((p) => p.links).filter((l) => /localhost|127\.0\.0\.1/.test(l.url))).toEqual([]);
  });

  test('resume-long: 여러 장(3장 이상) PDF도 검증 통과, 모든 쪽 A4', async ({ sites, browser }, testInfo) => {
    const pdf = await pdfFor('resume-long', { sites, browser }, testInfo);
    const r = await verifyAgainst('resume-long', pdf);
    expect(r.failures).toEqual([]);
    expect(r.pages).toBeGreaterThanOrEqual(3);
  });

  test('같은 배포의 resume.pdf(_site)는 접두사 경로에서 열리고 그 파일이 검증을 통과한다(r5: 홈의 다운로드 링크는 없다)', async ({ page, sites }) => {
    const file = path.join(siteDir(), 'resume.pdf');
    expect(existsSync(file), '`_site/resume.pdf` 없음: 빌드 뒤 scripts/build-pdf.mjs를 먼저 실행(quickstart §PDF)').toBe(true);
    const base = await sites();
    await page.goto(base);
    await expect(page.locator('a[href$="resume.pdf"], a[download]'), '이력서 화면에는 PDF 다운로드 링크가 없다').toHaveCount(0);
    const res = await page.request.get(new URL('/blueseo-resume/resume.pdf', base).href);
    expect(res.status()).toBe(200);
    expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-');
    expect((await verifyAgainst('default', file)).failures).toEqual([]);
  });

  test('contact-change: 바꾼 문장·연락처가 웹과 PDF에 함께 반영되고, 바꾸기 전 HTML과는 불일치로 실패한다', async ({ page, sites, browser }, testInfo) => {
    const resume = readResume('contact-change');
    const pdf = await pdfFor('contact-change', { sites, browser }, testInfo);
    expect((await verifyAgainst('contact-change', pdf)).failures).toEqual([]);
    await page.goto(await sites('contact-change'));
    await expect(page.locator('main#resume')).toContainText(resume.profile.summary);
    await expect(page.locator(`main#resume a[href="${resume.profile.contact.github_url}"]`)).toHaveCount(1);
    const model = await readPdf(pdf);
    expect(squash(model.pages.map((p) => p.text).join(''))).toContain(squash(resume.profile.summary));
    expect(model.pages.flatMap((p) => p.links.map((l) => l.url))).toContain(resume.profile.contact.github_url);
    const stale = await verifyAgainst('editor-layout', pdf);
    expect([...new Set(stale.failures.map((f) => f.code))].sort()).toEqual(['extra-link', 'text-mismatch']);
  });

  for (const [fixture, count] of PREFIX_FIXTURES) {
    test(`${fixture}: 기본 PDF의 대표 프로젝트 제목 (더미) 접두사가 ${count}회이고 검증 통과`, async ({ sites, browser }, testInfo) => {
      const p = readProjects(fixture).get(readResume(fixture).featured_project_ids[0]);
      const pdf = await pdfFor(fixture, { sites, browser }, testInfo);
      expect((await verifyAgainst(fixture, pdf)).failures).toEqual([]);
      const text = squash((await readPdf(pdf)).pages.map((x) => x.text).join(''));
      const core = squash(String(p.title).replace(/^\(더미\)\s*/, ''));
      const at = text.indexOf(core);
      expect(at, `PDF에 제목 "${p.title}"`).toBeGreaterThanOrEqual(0);
      let prefixes = 0;
      while (text.slice(0, at - prefixes * '(더미)'.length).endsWith('(더미)')) prefixes += 1;
      expect(prefixes).toBe(count);
      expect(squash(expectedTitle(p))).toBe(`${'(더미)'.repeat(count)}${core}`);
    });
  }

  test('AS5: r4 저장본(8mm·새 페이지)을 넣은 컨텍스트가 있어도 생성기(새 컨텍스트)와 그 홈의 기본 인쇄 모두 대상 블록의 쪽·위치가 같다', async ({ sites, browser }, testInfo) => {
    const base = await sites('editor-layout');
    const resume = readResume('editor-layout');
    const exp = resume.experience[0];
    const proj = resume.featured_project_ids[1];
    const KEY = 'resume-print-layout:v1:/blueseo-resume/'; // data-model §4
    const saved = JSON.stringify({ version: 1, savedAt: '2026-12-13T00:00:00.000Z', blocks: { [`exp-${exp.id}`]: { spaceBeforeMm: 8, startNewPage: false }, [`proj-${proj}`]: { spaceBeforeMm: 0, startNewPage: true } } });
    const clean = await readPdf(await pdfFor('editor-layout', { sites, browser }, testInfo, 'clean.pdf'));
    const target = { exp: locate(clean, exp.context), proj: locate(clean, readProjects('editor-layout').get(proj).title) };
    expect(target.exp, '경력 제목 위치').toBeTruthy();
    expect(target.proj, '프로젝트 제목 위치').toBeTruthy();

    const injected = await browser.newContext();
    try {
      const page = await injected.newPage();
      await page.goto(base);
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, saved]);
      expect(await page.evaluate((k) => localStorage.getItem(k), KEY), '저장본이 같은 origin에 실제로 저장됨').toBe(saved);

      // 1) 생성기: 새 컨텍스트라 저장본이 보이지 않고 PDF 위치가 같다
      const out = testInfo.outputPath('with-storage.pdf');
      const probe = probeBrowser(browser);
      await buildPdf({ url: base, publicBase: PUBLIC_BASE, out, browser: probe.browser });
      // R1-F-001: 생성기는 항목 수를 세는 것도 포함해 저장소에 닿지 않는다(접근 시도 기록 0건). 생성 컨텍스트의 저장소도 비어 있다.
      expect(probe.attempts, '생성 경로의 저장소 접근 시도').toEqual([]);
      expect(probe.states.flatMap((state) => state.origins.flatMap((origin) => origin.localStorage)), '생성기 컨텍스트의 localStorage 항목').toEqual([]);
      const gen = await readPdf(out);
      // 2) 저장본이 있는 홈 자체의 기본 인쇄(편집 전)도 같다
      await page.reload();
      expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe(saved);
      await page.emulateMedia({ media: 'print' });
      await page.evaluate(async () => { await document.fonts.load('16px "Pretendard Variable"', '홍길동 2024'); await document.fonts.ready; });
      const home = await readPdf(await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true }));
      for (const [name, model] of [['생성기', gen], ['저장본 있는 홈 인쇄', home]]) {
        expect(model.pages.length, name).toBe(clean.pages.length);
        for (const [k, t] of Object.entries(target)) {
          const got = locate(model, k === 'exp' ? exp.context : readProjects('editor-layout').get(proj).title);
          expect(got.page, `${name} ${k} 쪽`).toBe(t.page);
          expect(Math.abs(got.y - t.y), `${name} ${k} 위치 차이(pt)`).toBeLessThanOrEqual(0.5);
        }
      }

      // 3) 비교의 민감도: 저장값을 실제로 적용하면(편집기 동작 모사: ::before 8mm, break-before) 같은 비교가 차이를 잡는다
      await page.addStyleTag({ content: `@media print { [data-print-block="exp-${exp.id}"]::before { content: ""; display: block; height: 8mm; } [data-print-block="proj-${proj}"] { break-before: page; } }` });
      const applied = await readPdf(await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true }));
      const e = locate(applied, exp.context);
      expect(e.page).toBe(target.exp.page);
      expect(Math.abs(target.exp.y - e.y - (8 / 25.4) * 72), `8mm 적용 시 ${(target.exp.y - e.y).toFixed(2)}pt 아래로`).toBeLessThanOrEqual(1);
      const pr = locate(applied, readProjects('editor-layout').get(proj).title);
      expect(pr.page, '새 페이지 적용 시 다음 쪽').toBe(target.proj.page + 1);
    } finally {
      await injected.close();
    }
  });
});

test('build-pdf CLI: 실제 _site에서 종료 0이고 PDF를 만든다', async ({}, testInfo) => {
  const out = testInfo.outputPath('cli-ok.pdf');
  const r = spawnSync(process.execPath, ['scripts/build-pdf.mjs', '--site', siteDir(), '--public', PUBLIC_BASE, '--out', out], { encoding: 'utf8' });
  expect(r.status, r.stdout + r.stderr).toBe(0);
  expect(readFileSync(out).subarray(0, 5).toString()).toBe('%PDF-');
});

test('브라우저가 localStorage 접근을 차단해도 기본 PDF를 생성하고 검증한다(접근 시도 자체도 없다)', async ({ sites, browser }, testInfo) => {
  // 접근 즉시 SecurityError를 던지는 환경. 트랩은 시도를 기록한 뒤 던진다(R1-F-001: 숨기지 않고 센다).
  const probe = probeBrowser(browser, { block: true });
  const out = testInfo.outputPath('blocked-storage.pdf');
  await buildPdf({ url: await sites(), publicBase: PUBLIC_BASE, out, browser: probe.browser });
  expect(probe.attempts, '차단 환경에서도 생성 경로는 저장소에 닿지 않는다').toEqual([]);
  expect((await verifyAgainst('default', out)).failures).toEqual([]);
});

test('build-pdf CLI: 실제 사이트 사본에서 @font-face 선언만 지우면 종료 1이고 PDF를 만들지 않는다(fallback 출력 금지)', async ({}, testInfo) => {
  const root = testInfo.outputPath('no-font-face-site');
  cpSync(siteDir(), root, { recursive: true, filter: (src) => !src.endsWith('resume.pdf') });
  const css = path.join(root, 'assets', 'site.css');
  const before = readFileSync(css, 'utf8');
  const after = before.replace(/@font-face\s*\{[^}]*\}/g, '');
  expect(after, '사본에서 @font-face를 지웠다').not.toBe(before);
  expect(after).not.toContain('@font-face');
  writeFileSync(css, after);
  const out = testInfo.outputPath('no-font-face.pdf');
  const r = spawnSync(process.execPath, ['scripts/build-pdf.mjs', '--site', root, '--public', PUBLIC_BASE, '--out', out], { encoding: 'utf8' });
  expect(r.status, r.stdout + r.stderr).toBe(1);
  expect(r.stderr).toMatch(/글꼴/);
  expect(existsSync(out), '실패 시 출력 파일 없음').toBe(false);
});

test('verify-pdf CLI: 실제 PDF에서 통과 0, 다른 원고 HTML과 비교하면 1', async ({ sites, browser }, testInfo) => {
  const pdf = await pdfFor('default', { sites, browser }, testInfo);
  const run = (html) => spawnSync(process.execPath, ['scripts/verify-pdf.mjs', '--pdf', pdf, '--html', html, '--public', PUBLIC_BASE], { encoding: 'utf8' });
  const ok = run(path.join(siteDir(), 'index.html'));
  expect(ok.status, ok.stdout + ok.stderr).toBe(0);
  const bad = run(path.join(siteDir('contact-change'), 'index.html'));
  expect(bad.status).toBe(1);
  expect(bad.stdout).toMatch(/text-mismatch/);
  expect(readFileSync(pdf).subarray(0, 5).toString()).toBe('%PDF-');
});
