// R1-F-002(복원, fix-006 F-005의 현재 두 출력 경로판): 웹에서 인쇄 아이콘으로 여는 "웹 기본 인쇄"와 배포 PDF(scripts/build-pdf.mjs)가
// 같은 쪽 나눔·글자 위치·공개 링크 위치를 낸다. 편집기가 있던 때는 편집본 0mm와 비교했고, 지금은 같은 원고에서 두 출력 경로를 비교한다.
//   웹 기본 인쇄: 화면 매체로 연 페이지에서 실제 **인쇄 / PDF 저장** 아이콘을 누르고(window.print는 호출 기록 스텁) 그 상태를 page.pdf로 출력.
//   배포 PDF   : buildPdf — 새 컨텍스트, 인쇄 매체 선적용, 글꼴·이미지 로드 대기, 링크를 공개 주소로 재작성.
// 두 PDF의 텍스트 조각을 순서대로 맞대어 쪽·x·기준선 y를, 링크 주석의 쪽·사각형·공개 URL을 비교한다. 같은 Chromium 렌더라 차이는 0이어야 하고,
// 부동소수 렌더 오차만 COORD_TOL(0.05pt) 안에서 허용한다(기대를 느슨하게 바꾸지 않는다). 웹 인쇄의 링크는 로컬 주소이므로
// 배포 PDF와 같은 규칙(toPublicUrl)으로 공개 주소로 바꾼 값을 비교한다. 비교 자체가 차이를 잡는지 감도 시험(변형 출력)도 둔다.
// 실제 Windows Chrome·Edge 인쇄 창 저장(T044)과는 다르다.
import { readFileSync } from 'node:fs';
import { test, expect, PUBLIC_BASE, readResume, readProjects, expectedTitle } from './support/site.mjs';
import { buildPdf } from '../../scripts/build-pdf.mjs';
import { readPdf } from '../../scripts/pdf-read.mjs';
import { toPublicUrl } from '../../scripts/public-url.mjs';
import { readPdfImages } from './support/pdf-images.mjs';

const COORD_TOL = 0.05; // pt ≈ 0.018mm
const PT = 72 / 96;
const MARGIN_PT = 14 * (72 / 25.4);
const DATE_COLUMN_PT = (7 * 16 + 16) * PT; // 날짜 열 7rem + 간격 16px(site.css)
const pdfOptions = { format: 'A4', preferCSSPageSize: true, printBackground: true };
const squash = (s) => s.replace(/\s+/g, '');
const FIXTURES = ['default', 'home-edge', 'project-full', 'resume-real', 'resume-long', 'print-boundary', 'print-article', 'print-compare'];

async function ready(page) {
  await page.evaluate(async () => {
    await document.fonts.load('16px "Pretendard Variable"', '홍길동 2024.03–2024.12');
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; }))));
  });
}

/** 웹 기본 인쇄: 화면 매체로 연 페이지에서 실제 인쇄 아이콘을 눌러 호출을 확인하고 그 상태를 PDF로 출력한다. */
async function webPrint(page, base, mutate) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints += 1; }; });
  await page.goto(base);
  await ready(page);
  await page.getByRole('button', { name: '인쇄 / PDF 저장' }).click();
  expect(await page.evaluate(() => window.__prints), '인쇄 아이콘 한 번 = window.print 한 번').toBe(1);
  if (mutate) await mutate(page);
  const bytes = await page.pdf(pdfOptions);
  return { bytes, model: await readPdf(bytes), pageUrl: page.url() };
}

async function deployPdf(browser, base, testInfo, name = 'deploy.pdf') {
  const out = testInfo.outputPath(name);
  await buildPdf({ url: base, publicBase: PUBLIC_BASE, out, browser });
  const bytes = readFileSync(out);
  return { bytes, model: await readPdf(out) };
}

/** 두 PDF의 텍스트 조각 쪽·x·y와 링크 주석(쪽·사각형·공개 URL)을 순서대로 비교한다. web 링크는 공개 주소로 바꿔 비교한다. */
function coordinateDiff(web, deployed, pageUrl) {
  const flat = (m) => m.pages.flatMap((p) => p.items.map((it) => ({ page: p.number, str: it.str, x: it.x, y: it.y })));
  const links = (m, map) => m.pages.flatMap((p) => p.links.map((l) => ({ page: p.number, url: map(l.url), rect: l.rect })));
  const [iw, id] = [flat(web), flat(deployed)];
  const out = { pages: [web.pages.length, deployed.pages.length], items: [iw.length, id.length], textMismatch: [], moved: [], maxDelta: 0, links: [] };
  // 한쪽에만 더 있는 뒤쪽 조각도 차이다(웹 조각만 순회하면 배포 PDF의 추가 조각을 놓친다).
  if (iw.length !== id.length) out.textMismatch.push({ itemCount: [iw.length, id.length] });
  iw.forEach((a, i) => {
    const b = id[i];
    if (!b || a.str !== b.str) { out.textMismatch.push({ i, web: a.str, deployed: b?.str }); return; }
    const delta = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    out.maxDelta = Math.max(out.maxDelta, delta);
    if (a.page !== b.page || delta > COORD_TOL) out.moved.push({ str: a.str.slice(0, 24), web: [a.page, +a.x.toFixed(2), +a.y.toFixed(2)], deployed: [b.page, +b.x.toFixed(2), +b.y.toFixed(2)] });
  });
  const [lw, ld] = [links(web, (url) => toPublicUrl(url, pageUrl, PUBLIC_BASE)), links(deployed, (url) => url)];
  if (lw.length !== ld.length) out.links.push({ count: [lw.length, ld.length] });
  lw.forEach((a, i) => {
    const b = ld[i];
    if (!b || a.url !== b.url || a.page !== b.page || a.rect.some((v, k) => Math.abs(v - b.rect[k]) > COORD_TOL)) out.links.push({ web: a, deployed: b });
  });
  return out;
}

const anchorAt = (model, text) => {
  const head = squash(text).slice(0, 10);
  for (const p of model.pages) {
    const item = p.items.find((it) => squash(it.str).startsWith(head));
    if (item) return { page: p.number, x: +item.x.toFixed(2), y: +item.y.toFixed(2) };
  }
  return null;
};

/** 원고에서 기대하는 PDF 링크 수: 공개 가능한 연락처(비어 있지 않고 (더미)가 아닌 값)와 존재하는 대표 프로젝트 상세. */
function expectedLinkCount(fixture) {
  const resume = readResume(fixture);
  const projects = readProjects(fixture);
  const contacts = Object.values(resume.profile.contact ?? {}).map((v) => String(v ?? '').trim()).filter((v) => v && !v.startsWith('(더미)')).length;
  return contacts + resume.featured_project_ids.filter((id) => projects.has(id)).length;
}

test.describe('웹 기본 인쇄 = 배포 PDF: 쪽·글자 좌표·공개 링크 위치', () => {
  for (const fixture of FIXTURES) {
    test(`${fixture}: 모든 텍스트 조각의 쪽·x·기준선 y와 링크 사각형·공개 URL이 같다(±${COORD_TOL}pt)`, async ({ page, sites, browser }, testInfo) => {
      const base = await sites(fixture);
      const web = await webPrint(page, base);
      const deployed = await deployPdf(browser, base, testInfo);
      const diff = coordinateDiff(web.model, deployed.model, web.pageUrl);
      const resume = readResume(fixture);
      const projects = readProjects(fixture);
      // 이름 붙은 확인점: 첫·둘째 경력의 날짜·제목·첫 본문, 첫 대표 프로젝트 제목
      const names = [
        ...resume.experience.slice(0, 2).flatMap((e) => [e.period, e.context, e.contributions?.[0] ?? e.results?.[0]].filter(Boolean).map(String)),
        ...resume.featured_project_ids.filter((id) => projects.has(id)).slice(0, 1).map((id) => expectedTitle(projects.get(id))),
      ];
      const anchors = Object.fromEntries(names.map((n) => [n.slice(0, 20), [anchorAt(web.model, n), anchorAt(deployed.model, n)]]));
      testInfo.annotations.push({ type: 'coords', description: JSON.stringify({ pages: diff.pages, items: diff.items, maxDelta: diff.maxDelta, links: web.model.pages.flatMap((p) => p.links).length }) });
      expect(diff.pages[0], '두 출력의 쪽 수').toBe(diff.pages[1]);
      expect(diff.items[0]).toBeGreaterThan(10);
      expect(diff.textMismatch, '텍스트 조각 순서').toEqual([]);
      expect(diff.moved, `위치가 다른 조각(최대 ${diff.maxDelta.toFixed(3)}pt)`).toEqual([]);
      expect(diff.links, '링크 주석 쪽·사각형·공개 URL').toEqual([]);
      // 비교가 비어 있지 않다: 기대한 수의 링크가 실제로 PDF에 있다(연락처 + 대표 프로젝트 상세).
      expect(deployed.model.pages.flatMap((p) => p.links).length, '배포 PDF의 링크 수').toBe(expectedLinkCount(fixture));
      for (const [n, [a, b]] of Object.entries(anchors)) {
        expect(a, `${n} 웹 인쇄`).toBeTruthy();
        expect(b, `${n} 배포 PDF`).toEqual(a);
      }
    });
  }

  test('날짜 열: 두 출력 모두 날짜가 본문 왼쪽 끝(14mm)에, 제목이 날짜 열(7rem+16px) 오른쪽에 있다', async ({ page, sites, browser }, testInfo) => {
    const base = await sites('print-compare');
    const web = await webPrint(page, base);
    const deployed = await deployPdf(browser, base, testInfo);
    const experience = readResume('print-compare').experience.find((e) => e.period);
    for (const [name, model] of [['웹 인쇄', web.model], ['배포 PDF', deployed.model]]) {
      const date = anchorAt(model, experience.period);
      const title = anchorAt(model, experience.context);
      expect(date, `${name} 날짜`).toBeTruthy();
      expect(Math.abs(date.x - MARGIN_PT), `${name} 날짜 x ${date.x}`).toBeLessThanOrEqual(1);
      expect(Math.abs(title.x - date.x - DATE_COLUMN_PT), `${name} 제목 x - 날짜 x = ${(title.x - date.x).toFixed(2)}pt`).toBeLessThanOrEqual(1);
    }
  });

  test('여러 쪽·여러 공개 링크: 5쪽 이상, 링크가 첫 쪽(연락처)과 뒤쪽(프로젝트 상세)에 나뉘어 있고 두 출력의 쪽별 링크가 같다', async ({ page, sites, browser }, testInfo) => {
    const base = await sites('print-compare');
    const web = await webPrint(page, base);
    const deployed = await deployPdf(browser, base, testInfo);
    const perPage = (model) => model.pages.map((p) => p.links.map((l) => l.url));
    expect(deployed.model.pages.length).toBeGreaterThanOrEqual(5);
    const deployedLinks = perPage(deployed.model);
    expect(deployedLinks[0].length, '첫 쪽 연락처 링크(mailto·https 3개)').toBe(4);
    expect(deployedLinks[0].some((u) => u.startsWith('mailto:'))).toBe(true);
    const later = deployedLinks.slice(1).flat();
    expect(later.length, '뒤쪽 프로젝트 상세 링크').toBe(2);
    for (const u of later) expect(u.startsWith(`${PUBLIC_BASE}projects/`), u).toBe(true);
    for (const u of deployedLinks.flat()) expect(/127\.0\.0\.1|localhost/.test(u), `로컬 주소 금지: ${u}`).toBe(false);
    expect(perPage(web.model).map((urls) => urls.map((u) => toPublicUrl(u, web.pageUrl, PUBLIC_BASE)))).toEqual(deployedLinks);
  });

  test('사진: 두 출력에서 사진이 같은 쪽·같은 상자로 그려진다', async ({ page, sites, browser }, testInfo) => {
    const base = await sites('print-compare');
    const web = await webPrint(page, base);
    const deployed = await deployPdf(browser, base, testInfo);
    const [iw, id] = [await readPdfImages(web.bytes), await readPdfImages(deployed.bytes)];
    expect(id.flatMap((p) => p.images).length, '배포 PDF의 이미지 수').toBe(1);
    expect(iw.length).toBe(id.length);
    iw.forEach((p, i) => {
      expect(p.images.length, `${p.number}쪽 이미지 수`).toBe(id[i].images.length);
      p.images.forEach((img, k) => {
        for (const key of ['left', 'right', 'bottom', 'top']) expect(Math.abs(img[key] - id[i].images[k][key]), `${p.number}쪽 이미지 ${key}`).toBeLessThanOrEqual(COORD_TOL);
      });
    });
  });
});

// 비교 보조가 실제로 차이를 잡는지(느슨하지 않은지) 확인한다: 한쪽 출력만 변형해 같은 비교를 돌린다.
test.describe('비교의 감도: 변형한 웹 인쇄는 배포 PDF와 달라진다', () => {
  async function baseline(page, sites, browser, testInfo) {
    const base = await sites('print-compare');
    const deployed = await deployPdf(browser, base, testInfo);
    const same = await webPrint(page, base);
    expect(coordinateDiff(same.model, deployed.model, same.pageUrl), '변형 전에는 같다').toMatchObject({ textMismatch: [], moved: [], links: [] });
    return { base, deployed };
  }
  const mutated = async (context, base, css, extra = async () => {}) => {
    const page = await context.newPage();
    const web = await webPrint(page, base, async (p) => { if (css) await p.addStyleTag({ content: css }); await extra(p); });
    return web;
  };

  test('날짜를 0.75pt(1px)만 옮겨도 그 날짜 조각의 위치 차이로 잡힌다', async ({ page, sites, browser, context }, testInfo) => {
    const { base, deployed } = await baseline(page, sites, browser, testInfo);
    // padding은 그리기 순서를 바꾸지 않아 텍스트 조각 순서는 그대로이고 좌표만 달라진다.
    const web = await mutated(context, base, '@media print { #resume .work-heading .date { padding-top: 1px; } }');
    const diff = coordinateDiff(web.model, deployed.model, web.pageUrl);
    expect(diff.textMismatch, '조각 순서는 그대로').toEqual([]);
    expect(diff.maxDelta, `최대 ${diff.maxDelta.toFixed(3)}pt`).toBeGreaterThan(COORD_TOL);
    expect(diff.maxDelta).toBeLessThan(1.5);
    expect(diff.moved.some((m) => /^\d{4}\.\d{2}/.test(m.str)), `이동한 조각: ${diff.moved.slice(0, 3).map((m) => m.str).join(' / ')}`).toBe(true);
  });

  test('날짜 열을 없애(제목 위 한 줄) 배치하면 쪽·좌표 차이로 잡힌다', async ({ page, sites, browser, context }, testInfo) => {
    const { base, deployed } = await baseline(page, sites, browser, testInfo);
    const web = await mutated(context, base, '@media print { .home .work-heading { display: block !important; } .home .work-body { margin-inline-start: 0 !important; } }');
    const diff = coordinateDiff(web.model, deployed.model, web.pageUrl);
    expect(diff.moved.length + diff.textMismatch.length + Math.abs(diff.pages[0] - diff.pages[1])).toBeGreaterThan(0);
  });

  test('항목 앞에 새 쪽을 강제하면 쪽 수 또는 쪽 배치 차이로 잡힌다', async ({ page, sites, browser, context }, testInfo) => {
    const { base, deployed } = await baseline(page, sites, browser, testInfo);
    const web = await mutated(context, base, '@media print { #resume article:nth-of-type(3) { break-before: page; } }');
    const diff = coordinateDiff(web.model, deployed.model, web.pageUrl);
    expect(diff.moved.length + Math.abs(diff.pages[0] - diff.pages[1])).toBeGreaterThan(0);
  });

  test('배포 PDF에만 마지막 텍스트가 더 있으면(웹 인쇄가 끝 조각을 숨기면) 텍스트 조각 수 차이로 잡힌다', async ({ page, sites, browser, context }, testInfo) => {
    const { base, deployed } = await baseline(page, sites, browser, testInfo);
    // 웹 인쇄에서만 본문 맨 끝 요소의 글자를 빼되 자리는 그대로 둔다(visibility:hidden은 배치를 바꾸지 않아 쪽 수·앞쪽 조각이 같다).
    // 웹 조각만 순회하는 비교는 배포 PDF에만 있는 끝 조각을 놓친다.
    const web = await mutated(context, base, '', (p) => p.evaluate(() => {
      const last = [...document.querySelectorAll('#resume p, #resume li')].filter((e) => e.textContent.trim()).at(-1);
      last.style.visibility = 'hidden';
    }));
    const diff = coordinateDiff(web.model, deployed.model, web.pageUrl);
    expect(diff.items[1] - diff.items[0], '배포 PDF가 더 많은 조각을 가진다').toBeGreaterThan(0);
    expect(diff.pages[0], '쪽 수는 같다').toBe(diff.pages[1]);
    expect(diff.textMismatch, '조각 수 차이를 잡는다').not.toEqual([]);
  });

  test('링크 대상이 다르면(공개 URL) 링크 비교가 잡는다', async ({ page, sites, browser, context }, testInfo) => {
    const { base, deployed } = await baseline(page, sites, browser, testInfo);
    const web = await mutated(context, base, '', (p) => p.evaluate(() => {
      const a = document.querySelector('main#resume a.project-destination');
      a.setAttribute('href', '/blueseo-resume/projects/no-such-project/');
    }));
    const diff = coordinateDiff(web.model, deployed.model, web.pageUrl);
    expect(diff.links.length).toBeGreaterThan(0);
  });

  test('링크 사각형만 달라져도(글자 위치는 그대로) 링크 비교가 잡는다', async ({ page, sites, browser, context }, testInfo) => {
    const { base, deployed } = await baseline(page, sites, browser, testInfo);
    const web = await mutated(context, base, '@media print { #resume .contact a { padding-inline-end: 3px; display: inline-block; } }');
    const diff = coordinateDiff(web.model, deployed.model, web.pageUrl);
    expect(diff.links.length + diff.moved.length).toBeGreaterThan(0);
  });
});
