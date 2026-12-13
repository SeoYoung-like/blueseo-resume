// T036(회귀·D2-02): 편집기 추가 후 기본 PDF 무변화, D2 인쇄 세부 값, 편집 PDF(0·8mm·새 페이지)와 기본 PDF의 쪽별 대조,
// 브라우저 인쇄(편집기 열린 상태, Q-01) 경로, 실제 인쇄 버튼 호출 시점의 출력과 제목 접두사 1·1·0.
// 편집 PDF는 실제 **인쇄 / PDF 저장** 버튼을 누르고(window.print는 호출 기록 스텁, afterprint 미발생으로 body.print-editing 유지)
// 그 상태에서 page.pdf로 만든다. Windows Chrome·Edge의 인쇄 창 저장(T044)과는 다르다.
import { test, expect, PUBLIC_BASE, readResume, readProjects, expectedTitle } from './support/site.mjs';
import { KEY, openEditor, squash } from './support/editor.mjs';
import { buildPdf } from '../../scripts/build-pdf.mjs';
import { readPdf } from '../../scripts/pdf-read.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const PT = 72 / 25.4; // 1mm = 2.835pt
const pdfOptions = { format: 'A4', preferCSSPageSize: true, printBackground: true };
const pageTexts = (model) => model.pages.map((p) => squash(p.text));

/** 증거 실행(CAPTURE_EVIDENCE=<폴더>)에서만 PDF 바이트를 남긴다. 판정에는 쓰지 않는다. */
function keep(name, bytes) {
  if (!process.env.CAPTURE_EVIDENCE || !name) return;
  const dir = path.resolve(process.env.CAPTURE_EVIDENCE);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${name}.pdf`), bytes);
}

async function fontsReady(page) {
  await page.evaluate(async () => { await document.fonts.load('16px "Pretendard Variable"', '홍길동 2024.03–2024.12'); await document.fonts.ready; });
}

/** 편집기에서 값을 정하고 실제 인쇄 버튼을 눌러, 호출 시점 상태 그대로 PDF를 만든다. */
async function editorPdf(page, setup = async () => {}, name = null) {
  await openEditor(page);
  await setup(page);
  await page.evaluate(() => {
    window.__printCalls = [];
    window.print = () => window.__printCalls.push({
      editing: document.body.classList.contains('print-editing'),
      outputBlocks: document.querySelectorAll('#print-output [data-print-block]').length,
      publicBlocks: document.querySelectorAll('main#resume [data-print-block]').length,
    });
  });
  await page.locator('#print-layout').click();
  const [call] = await page.evaluate(() => window.__printCalls);
  expect(call.editing, '인쇄 호출 시점 body.print-editing').toBe(true);
  await fontsReady(page);
  const bytes = await page.pdf(pdfOptions);
  keep(name, bytes);
  const model = await readPdf(bytes);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  return { model, call };
}

async function setBlock(page, id, { mm = 0, newPage = false } = {}) {
  await page.locator('#print-block-select').selectOption(id);
  for (let i = 0; i < mm / 2; i += 1) await page.locator('#space-plus').click();
  if (newPage) await page.locator('#page-break').check();
}

/** 텍스트 조각(앞 10자)이 처음 나오는 쪽과 y(pt). */
function locate(model, text) {
  const head = squash(text).slice(0, 10);
  for (const p of model.pages) {
    const item = p.items.find((it) => squash(it.str).startsWith(head));
    if (item) return { page: p.number, y: item.y };
  }
  return null;
}

/** 쪽의 첫 텍스트 조각(읽기 순서 첫째)이 주어진 텍스트로 시작하는지. */
const startsPage = (model, n, text) => squash(model.pages[n - 1].items.map((i) => i.str).join('')).startsWith(squash(text).slice(0, 12));

/** D2 긴 원고 검수(D1-06): 소개 뒤 195mm 빈 요소, 첫 경력 본문에 36줄. 공개 이력서 DOM에 넣은 뒤 편집기를 연다. */
async function injectD2Long(page) {
  await page.evaluate(() => {
    const space = document.createElement('div');
    space.style.height = '195mm';
    space.dataset.fixture = 'd2-long-space';
    document.querySelector('main#resume .print-group.summary').append(space);
    const notes = document.querySelector('main#resume [data-print-block^="exp-"]').closest('article').querySelector('.work-notes');
    for (let i = 1; i <= 36; i += 1) {
      const line = document.createElement('p');
      line.style.marginBottom = '4mm';
      line.textContent = `(더미) 긴 경력 검수 ${String(i).padStart(2, '0')} · 긴 경력 항목이 다음 페이지에서 계속 이어지는 흐름을 확인합니다.`;
      notes.append(line);
    }
  });
}

test.describe('T036 D2 인쇄 세부 값', () => {
  test('공개 이력서 인쇄(#resume)와 편집 미리보기 종이(.paper-type)가 같은 D2 값(10.5pt·1.45, 제목 25/14/11.5pt, 보조 9.5pt, 간격 18·9·7·4px)', async ({ page, sites }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(await sites('editor-layout'));
    await openEditor(page);
    const read = (root) => page.evaluate((r) => {
      const q = (s) => document.querySelector(`${r} ${s}`);
      const cs = (el) => getComputedStyle(el);
      const lead = (prefix) => document.querySelector(`${r} [data-print-block^="${prefix}"]`);
      return {
        body: [cs(q('.summary p')).fontSize, cs(q('.summary p')).lineHeight],
        h1: cs(q('h1')).fontSize,
        h2: cs(q('.summary h2')).fontSize,
        h3: cs(lead('exp-').querySelector('h3')).fontSize,
        title: cs(q('.profile .title')).fontSize,
        small: [cs(q('.date')).fontSize, cs(q('.work-role')).fontSize, cs(q('.inline-link')).fontSize],
        groupGap: cs(q('.print-group.summary')).marginBlockStart,
        ruleTop: cs(lead('exp-')).paddingBlockStart,
        leadTitleGap: cs(q('.section-lead-title')).marginBlockEnd,
        firstBody: cs(q('.work-first')).marginBlockStart,
        digits: cs(q('.date')).fontVariantNumeric,
      };
    }, root);
    const sheet = await read('#editor-sheet');
    await page.locator('#close-editor').click();
    await page.emulateMedia({ media: 'print' });
    const print = await read('main#resume');
    const D2 = {
      body: ['14px', '20.3px'], h1: '33.3333px', h2: '18.6667px', h3: '15.3333px', title: '14.6667px',
      small: ['12.6667px', '12.6667px', '12.6667px'], groupGap: '18px', ruleTop: '9px', leadTitleGap: '7px', firstBody: '4px', digits: 'normal',
    };
    expect(print).toEqual(D2);
    expect(sheet).toEqual(D2);
  });
});

test.describe('T036 편집 PDF와 기본 PDF', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1280, height: 900 }));

  test('실제 원고: 편집기 추가 후 기본 PDF에 편집 UI 없음, 0mm 편집 PDF와 쪽별 텍스트·링크 일치, 날짜 숫자 추출', async ({ page, sites, browser }, testInfo) => {
    const base = await sites('editor-layout');
    const out = testInfo.outputPath('default.pdf');
    await buildPdf({ url: base, publicBase: PUBLIC_BASE, out, browser });
    const def = await readPdf(out);
    const all = def.pages.map((p) => p.text).join('');
    for (const ui of ['인쇄 편집', '편집 닫기', '임시저장', '기본 배치로 초기화', 'A4 미리보기', '수동 페이지 시작', 'PDF로 저장', '기본 PDF 다운로드']) expect(all).not.toContain(ui);
    const period = readResume('editor-layout').experience[0].period;
    expect(squash(all)).toContain(squash(String(period).replace(/^\(더미\)\s*/, '')));
    await page.goto(base);
    const { model: zero, call } = await editorPdf(page, undefined, 'real-editor-0mm');
    expect(call.outputBlocks).toBe(call.publicBlocks);
    testInfo.annotations.push({ type: 'pages', description: `기본 ${def.pages.length}쪽, 0mm 편집 ${zero.pages.length}쪽` });
    expect(pageTexts(zero)).toEqual(pageTexts(def));
    expect(zero.pages.map((p) => p.links.map((l) => l.url))).toEqual(def.pages.map((p) => p.links.map((l) => l.url)));
    expect(zero.pages.map((p) => [Math.round(p.width), Math.round(p.height)])).toEqual(def.pages.map(() => [595, 842]));
  });

  test('실제 원고 8mm: 앞 항목 그대로, 선택 묶음(섹션 제목·항목 제목)과 이후 항목 +8mm(±0.5mm), 같은 쪽', async ({ page, sites }) => {
    const resume = readResume('editor-layout');
    const exp = resume.experience[0];
    const projects = readProjects('editor-layout');
    const anchors = [['profile', resume.profile.name], ['summary', '소개'], ['section', '경력'], ['exp', exp.context], ...resume.featured_project_ids.map((id) => [id, expectedTitle(projects.get(id))])];
    await page.goto(await sites('editor-layout'));
    const { model: zero } = await editorPdf(page);
    await page.locator('#close-editor').click();
    const { model: eight } = await editorPdf(page, (p) => setBlock(p, `exp-${exp.id}`, { mm: 8 }), 'real-editor-8mm');
    const before = new Set(['profile', 'summary']);
    for (const [name, text] of anchors) {
      const a = locate(zero, text);
      const b = locate(eight, text);
      expect(a, `${name} 0mm 위치`).toBeTruthy();
      if (b.page !== a.page) continue; // 쪽이 넘어간 뒤 항목은 같은 쪽 비교 대상이 아님
      const down = a.y - b.y;
      if (before.has(name)) expect(Math.abs(down), `${name} 앞 항목`).toBeLessThanOrEqual(0.1);
      else expect(Math.abs(down - 8 * PT), `${name} ${(down / PT).toFixed(2)}mm`).toBeLessThanOrEqual(0.5 * PT);
    }
    expect(locate(eight, exp.context).page).toBe(locate(zero, exp.context).page);
  });

  test('실제 원고 새 페이지: 둘째 대표 프로젝트 묶음이 새 쪽 첫 줄, 원고 한 번, 빈 장·첫 쪽 나눔 없음', async ({ page, sites }) => {
    const resume = readResume('editor-layout');
    const second = resume.featured_project_ids[1];
    const title = expectedTitle(readProjects('editor-layout').get(second));
    await page.goto(await sites('editor-layout'));
    const { model } = await editorPdf(page, async (p) => {
      await setBlock(p, 'profile', {});
      await expect(p.locator('#page-break')).toBeDisabled();
      await setBlock(p, `proj-${second}`, { newPage: true });
    }, 'real-editor-break-second-project');
    const at = locate(model, title);
    expect(at.page).toBeGreaterThan(1);
    expect(startsPage(model, at.page, title), `쪽 ${at.page} 첫 줄`).toBe(true);
    expect(startsPage(model, 1, resume.profile.name), '첫 쪽은 프로필로 시작').toBe(true);
    for (const p of model.pages) expect(squash(p.text).length, `쪽 ${p.number} 빈 장 아님`).toBeGreaterThan(0);
    const text = squash(model.pages.map((p) => p.text).join(''));
    expect(text.split(squash(title)).length - 1, '제목 한 번(원본·복사본 중복 없음)').toBe(1);
    expect(text.split(squash(resume.profile.name)).length - 1).toBe(1);
  });

  test('D2 긴 원고(소개 뒤 195mm + 경력 36줄): 기본과 0mm 쪽별 일치, 묶음은 한 쪽·본문은 다음 장으로, 8·24mm·새 페이지에서도 빈 장 없음', async ({ page, sites }) => {
    const resume = readResume('editor-layout');
    const exp = resume.experience[0];
    const lead = [ '경력', exp.context, exp.contributions[0] ];
    await page.goto(await sites('editor-layout'));
    await injectD2Long(page);
    await page.emulateMedia({ media: 'print' });
    await fontsReady(page);
    const longBytes = await page.pdf(pdfOptions);
    keep('d2-long-default', longBytes);
    const def = await readPdf(longBytes);
    await page.emulateMedia({ media: null });
    expect(def.pages.length, 'D2: 3장').toBe(3);
    const leadPages = (m) => lead.map((k) => locate(m, k)?.page);
    expect(new Set(leadPages(def)).size, `묶음 한 쪽 ${leadPages(def)}`).toBe(1);
    expect(leadPages(def)[0]).toBe(2);
    expect(squash(def.pages[2].text)).toContain(squash('(더미) 긴 경력 검수'));
    const { model: zero } = await editorPdf(page, undefined, 'd2-long-editor-0mm');
    expect(pageTexts(zero)).toEqual(pageTexts(def));
    for (const [name, setup] of [
      ['8mm', (p) => setBlock(p, `exp-${exp.id}`, { mm: 8 })],
      ['24mm', (p) => setBlock(p, `exp-${exp.id}`, { mm: 16 })],
      ['새 페이지', (p) => setBlock(p, `exp-${exp.id}`, { newPage: true })],
    ]) {
      await page.locator('#close-editor').click();
      const { model } = await editorPdf(page, setup, `d2-long-editor-${name === '새 페이지' ? '24mm-break' : name}`);
      expect(new Set(leadPages(model)).size, `${name} 묶음 한 쪽 ${leadPages(model)}`).toBe(1);
      for (const p of model.pages) expect(squash(p.text).length, `${name} 쪽 ${p.number} 빈 장 아님`).toBeGreaterThan(0);
      if (name === '새 페이지') expect(startsPage(model, leadPages(model)[0], '경력'), '새 쪽 첫 줄은 섹션 제목').toBe(true);
    }
    await expect(page.locator('#margin-value')).toHaveText('24mm');
  });

  test('Q-01 편집기 열린 상태의 브라우저 인쇄: 편집값(24mm·새 페이지) 없이 기본과 같은 쪽·텍스트, 공개 주소, 끝나면 원래 주소와 편집 UI 복귀', async ({ page, sites, browser }, testInfo) => {
    const base = await sites('editor-layout');
    const out = testInfo.outputPath('default.pdf');
    await buildPdf({ url: base, publicBase: PUBLIC_BASE, out, browser });
    const def = await readPdf(out);
    const exp = `exp-${readResume('editor-layout').experience[0].id}`;
    await page.goto(base);
    const hrefs = await page.locator('main#resume a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    await openEditor(page);
    await setBlock(page, exp, { mm: 24 });
    await setBlock(page, 'proj-sample-support-triage', { newPage: true });
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    await fontsReady(page);
    const ctrlBytes = await page.pdf(pdfOptions);
    keep('real-editor-open-browser-print', ctrlBytes);
    const ctrlP = await readPdf(ctrlBytes);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    expect(pageTexts(ctrlP)).toEqual(pageTexts(def));
    expect(ctrlP.pages.map((p) => p.links.map((l) => l.url))).toEqual(def.pages.map((p) => p.links.map((l) => l.url)));
    expect(locate(ctrlP, readResume('editor-layout').experience[0].context)).toEqual(locate(def, readResume('editor-layout').experience[0].context));
    expect(await page.locator('main#resume a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(hrefs);
    await expect(page.locator('#print-editor')).toHaveJSProperty('open', true);
    await expect(page.locator('#page-break')).toBeChecked();
    await page.locator('#print-block-select').selectOption(exp);
    await expect(page.locator('#margin-value')).toHaveText('24mm');
    await expect(page.locator('body')).not.toHaveClass(/print-editing/);
  });

  test('저장값(8mm·새 페이지)을 넣은 상태에서도 기본 다운로드 생성기는 기본 배치(0mm 편집 PDF와 쪽별 일치)', async ({ page, sites, browser }, testInfo) => {
    const base = await sites('editor-layout');
    const exp = `exp-${readResume('editor-layout').experience[0].id}`;
    await page.goto(base);
    await page.evaluate(([k, id]) => localStorage.setItem(k, JSON.stringify({ version: 1, savedAt: '2026-12-13T00:00:00.000Z', blocks: { [id]: { spaceBeforeMm: 8, startNewPage: false }, 'proj-sample-support-triage': { spaceBeforeMm: 0, startNewPage: true } } })), [KEY, exp]);
    const out = testInfo.outputPath('stored.pdf');
    const r = await buildPdf({ url: base, publicBase: PUBLIC_BASE, out, browser });
    expect(r.storageItems).toBe(0);
    const stored = await readPdf(out);
    await page.reload();
    await openEditor(page);
    await page.locator('#print-block-select').selectOption(exp);
    await expect(page.locator('#margin-value'), '저장본이 편집기에는 적용됨').toHaveText('8mm');
    await page.locator('#reset-layout').click();
    await page.locator('#close-editor').click();
    const { model: zero } = await editorPdf(page);
    expect(pageTexts(stored)).toEqual(pageTexts(zero));
  });
});

/**
 * fix-006 F-005: 두 PDF의 텍스트 조각을 순서대로 맞대어 쪽·x·기준선 y를, 링크 주석의 URL·사각형을 비교한다.
 * 같은 Chromium 렌더라 차이는 0이어야 한다. 부동소수 렌더 오차만 COORD_TOL(0.05pt ≈ 0.018mm) 안에서 허용.
 */
const COORD_TOL = 0.05;
function coordinateDiff(a, b) {
  const flat = (m) => m.pages.flatMap((p) => p.items.map((it) => ({ page: p.number, str: it.str, x: it.x, y: it.y })));
  const links = (m) => m.pages.flatMap((p) => p.links.map((l) => ({ page: p.number, url: l.url, rect: l.rect })));
  const [ia, ib] = [flat(a), flat(b)];
  const out = { pages: [a.pages.length, b.pages.length], items: [ia.length, ib.length], textMismatch: [], moved: [], maxDelta: 0, links: [] };
  ia.forEach((x, i) => {
    const y = ib[i];
    if (!y || x.str !== y.str) { out.textMismatch.push({ i, a: x.str, b: y?.str }); return; }
    const d = Math.max(Math.abs(x.x - y.x), Math.abs(x.y - y.y));
    out.maxDelta = Math.max(out.maxDelta, d);
    if (x.page !== y.page || d > COORD_TOL) out.moved.push({ str: x.str.slice(0, 24), a: [x.page, +x.x.toFixed(2), +x.y.toFixed(2)], b: [y.page, +y.x.toFixed(2), +y.y.toFixed(2)] });
  });
  const [la, lb] = [links(a), links(b)];
  if (la.length !== lb.length) out.links.push({ count: [la.length, lb.length] });
  la.forEach((l, i) => {
    const m = lb[i];
    if (!m || m.url !== l.url || m.page !== l.page || l.rect.some((v, k) => Math.abs(v - m.rect[k]) > COORD_TOL)) out.links.push({ a: l, b: m });
  });
  return out;
}
const anchorAt = (model, text) => {
  const head = squash(text).slice(0, 10);
  for (const p of model.pages) { const it = p.items.find((x) => squash(x.str).startsWith(head)); if (it) return [p.number, +it.x.toFixed(2), +it.y.toFixed(2)]; }
  return null;
};

test.describe('fix-006 F-005 기본 PDF와 0mm 편집 PDF의 좌표 일치', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1280, height: 900 }));

  for (const fixture of ['default', 'resume-long', 'print-boundary', 'project-full', 'home-edge']) {
    test(`${fixture}: 모든 텍스트 조각의 쪽·x·기준선 y와 링크 사각형이 같다(±${COORD_TOL}pt)`, async ({ page, sites, browser }, testInfo) => {
      const base = await sites(fixture);
      const out = testInfo.outputPath('default.pdf');
      await buildPdf({ url: base, publicBase: PUBLIC_BASE, out, browser });
      const def = await readPdf(out);
      await page.goto(base);
      const { model: zero } = await editorPdf(page, undefined, `f005-${fixture}-editor-0mm`);
      const diff = coordinateDiff(def, zero);
      // 이름 붙은 확인점: 날짜·첫 경력 제목·첫 불릿·후속 경력·대표 프로젝트 제목
      const resume = readResume(fixture);
      const projects = readProjects(fixture);
      const names = [
        ...resume.experience.slice(0, 2).flatMap((e) => [e.period, e.context, e.contributions?.[0] ?? e.results?.[0]].filter(Boolean).map(String)),
        ...resume.featured_project_ids.filter((id) => projects.has(id)).slice(0, 2).map((id) => expectedTitle(projects.get(id))),
      ];
      const anchors = Object.fromEntries(names.map((n) => [n.slice(0, 20), [anchorAt(def, n), anchorAt(zero, n)]]));
      keep(`f005-${fixture}-default`, readFileSync(out));
      testInfo.annotations.push({ type: 'coords', description: JSON.stringify({ pages: diff.pages, items: diff.items, maxDelta: diff.maxDelta, moved: diff.moved.length, anchors }) });
      expect(diff.textMismatch, '텍스트 조각 순서').toEqual([]);
      expect(diff.items[0]).toBeGreaterThan(10);
      expect(diff.moved, `위치가 다른 조각(최대 ${diff.maxDelta.toFixed(3)}pt)`).toEqual([]);
      expect(diff.links).toEqual([]);
      for (const [n, [a, b]] of Object.entries(anchors)) { expect(a, `${n} 기본 PDF`).toBeTruthy(); expect(b, n).toEqual(a); }
    });
  }

  test('D2 긴 원고: 기본 인쇄와 0mm 편집 PDF 좌표 일치, 3쪽·3쪽 첫 줄은 24번째 검수 줄(D2 경계 유지)', async ({ page, sites }) => {
    await page.goto(await sites('editor-layout'));
    await injectD2Long(page);
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); // 공개 주소로(기본 PDF와 같은 링크)
    await page.emulateMedia({ media: 'print' });
    await fontsReady(page);
    const bytes = await page.pdf(pdfOptions);
    keep('f005-d2-long-default', bytes);
    const def = await readPdf(bytes);
    await page.emulateMedia({ media: null });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    const { model: zero } = await editorPdf(page, undefined, 'f005-d2-long-editor-0mm');
    for (const m of [def, zero]) {
      expect(m.pages.length).toBe(3);
      expect(squash(m.pages[2].items.map((i) => i.str).join('')).startsWith(squash('(더미) 긴 경력 검수 24'))).toBe(true);
    }
    const diff = coordinateDiff(def, zero);
    expect(diff.textMismatch).toEqual([]);
    expect(diff.moved, `위치가 다른 조각(최대 ${diff.maxDelta.toFixed(3)}pt)`).toEqual([]);
    expect(diff.links).toEqual([]);
  });
});

test.describe('T036 SC-004 편집 PDF 제목 접두사', () => {
  for (const [fixture, count] of [['sample-no-prefix', 1], ['sample-with-prefix', 1], ['real-project', 0]]) {
    test(`${fixture}: 인쇄 버튼 출력에서 새 페이지 첫 줄·원고 한 번 확인 뒤 대표 제목 (더미) ${count}회`, async ({ page, sites }) => {
      const resume = readResume(fixture);
      const id = resume.featured_project_ids[0];
      const p = readProjects(fixture).get(id);
      const title = expectedTitle(p);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(await sites(fixture));
      const { model } = await editorPdf(page, (pg) => setBlock(pg, `proj-${id}`, { newPage: true }));
      const core = squash(String(p.title).replace(/^\(더미\)\s*/, ''));
      const at = locate(model, '대표 프로젝트');
      expect(at.page).toBeGreaterThan(1);
      expect(startsPage(model, at.page, '대표 프로젝트'), '선택 묶음(섹션 제목 포함)이 새 쪽 첫 줄').toBe(true);
      const text = squash(model.pages.map((x) => x.text).join(''));
      expect(text.split(core).length - 1, '원고 한 번').toBe(1);
      const i = text.indexOf(core);
      let prefixes = 0;
      while (text.slice(0, i - prefixes * '(더미)'.length).endsWith('(더미)')) prefixes += 1;
      expect(prefixes).toBe(count);
      expect(squash(title)).toBe(`${'(더미)'.repeat(count)}${core}`);
    });
  }
});
