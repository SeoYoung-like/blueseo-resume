// T025: 기본 인쇄 구조(FR-030, US4 AS1, Edge Case 1). 실제 Chromium 인쇄 에뮬레이션과 page.pdf 결과(pdfjs)로 확인한다.
// 세부 시각 값(글자 크기·간격)의 디자인 대조는 T036. 여기서는 구조: 화면 전용 숨김, A4·14mm, 묶음 보호, URL 병기 없음.
import { test, expect } from './support/site.mjs';
import { readPdf } from '../../scripts/pdf-read.mjs';

const A4 = { width: 595.28, height: 841.89 };
const MARGIN_PT = (14 / 25.4) * 72; // 39.69pt
const squash = (s) => s.replace(/\s+/g, '');

/**
 * 인쇄 매체로 바꾸고 본문 글꼴이 실제로 선언·로드됐는지 확인한다(fix-005 F-001).
 * 선언이 없으면 fonts.load()는 빈 배열이고 check()는 true일 수 있으므로, 인쇄에 쓰는 한글·숫자로 불러온
 * FontFace가 하나 이상이고 모두 Pretendard Variable·loaded인지 본다.
 */
async function openForPrint(page, url) {
  await page.goto(url);
  await page.emulateMedia({ media: 'print' });
  const faces = await page.evaluate(async () => {
    const loaded = await document.fonts.load('16px "Pretendard Variable"', '홍길동 경력 2024.03–2024.12');
    await document.fonts.ready;
    return loaded.map((f) => ({ family: f.family.replace(/["']/g, ''), status: f.status }));
  });
  expect(faces.length, '인쇄 글자에 맞는 FontFace').toBeGreaterThan(0);
  for (const f of faces) expect(f).toEqual({ family: 'Pretendard Variable', status: 'loaded' });
}

/** 인쇄 묶음의 필수 키(섹션 제목·항목 제목·첫 본문). 없으면 null로 남겨 시험이 실패하게 한다(fix-005 F-003). */
const LEAD_KEYS = () => [...document.querySelectorAll('main#resume [data-print-block]')].map((lead) => {
  const id = lead.dataset.printBlock;
  const text = (el) => (el ? el.innerText : null);
  const keys = {};
  if (lead.querySelector('h2')) keys.section = text(lead.querySelector('h2'));
  if (id.startsWith('exp-')) Object.assign(keys, { title: text(lead.querySelector('h3')), body: text(lead.querySelector('.work-first li, p.work-first')) });
  else if (id.startsWith('proj-')) Object.assign(keys, { title: text(lead.querySelector('h3')), body: text(lead.querySelector(':scope > h3 ~ p:not(.project-meta)')), meta: Boolean(lead.querySelector('.project-meta')) });
  else if (id.startsWith('section-')) keys.body = text(lead.querySelector('h2 ~ ul > li, h2 ~ p'));
  return { id, keys };
});

/** 각 키가 들어 있는 PDF 쪽 번호(공백 제거 비교). 한 키가 두 쪽에 걸치면 빈 배열. */
const pagesOf = (pages, key) => pages.flatMap((p) => (squash(p.text).includes(squash(key)) ? [p.number] : []));
const sharedPages = (pages, keys) => keys.map((k) => pagesOf(pages, k)).reduce((a, b) => a.filter((n) => b.includes(n)));

const pdfOf = async (page) => readPdf(await page.pdf({ preferCSSPageSize: true, printBackground: true }));

// A4(210×297mm)에서 @page 14mm를 뺀 인쇄 영역(CSS px, 96dpi).
const PAGE_AREA_PX = { width: ((210 - 28) / 25.4) * 96, height: ((297 - 28) / 25.4) * 96 };

/**
 * 시험 전용 페이지 경계 통제(BATCH-007 Q-CI-001). 고정 길이 원고로 경계를 맞추면 글꼴 렌더링·줄바꿈이 다른 OS(GitHub Ubuntu
 * Chromium 등)에서 경계가 묶음 밖으로 밀린다. 대신 대상 묶음마다 바로 앞에 강제 쪽나눔(break-before: page) 빈 블록을 넣고,
 * 그 높이를 인쇄 폭에서 잰 실제 위치로 정해 첫 본문 첫 줄이 쪽 끝에서 절반쯤 넘치게 한다. 보호 규칙이 없으면 섹션·항목 제목은
 * 앞 쪽 끝, 첫 본문은 다음 쪽이 되고, 보호 규칙이 있으면 묶음 전체가 다음 쪽으로 간다. 제품 CSS(.print-lead 등)는 바꾸지 않는다.
 * @returns 대상별 측정값(빈 블록 높이, 블록 시작 기준 제목 아래·첫 줄 위치와 줄 높이, px)
 */
async function pinLeadsAtPageEnd(page, ids) {
  await page.setViewportSize({ width: Math.ceil(PAGE_AREA_PX.width), height: 900 });
  return page.evaluate(({ ids, area }) => ids.map((id) => {
    const lead = document.querySelector(`main#resume [data-print-block="${id}"]`);
    const body = id.startsWith('exp-') ? lead.querySelector('.work-first li, p.work-first') : lead.querySelector(':scope > h3 ~ p:not(.project-meta)');
    const spacer = document.createElement('div');
    spacer.setAttribute('data-test-page-boundary', id);
    spacer.style.cssText = 'break-before: page; height: 0; margin: 0; padding: 0; border: 0;';
    lead.before(spacer);
    const range = document.createRange();
    range.selectNodeContents(body);
    const line = range.getClientRects()[0];
    const top = spacer.getBoundingClientRect().top;
    const firstLineTop = line.top - top;
    const titleBottom = lead.querySelector('h3').getBoundingClientRect().bottom - top;
    const height = area - line.height / 2 - firstLineTop;
    spacer.style.height = `${height}px`;
    return { id, height, titleBottom, firstLineTop, lineHeight: line.height };
  }), { ids, area: PAGE_AREA_PX.height });
}

test.describe('기본 인쇄(홈)', () => {
  test('화면 전용(메뉴·PDF 버튼·다운로드)은 숨기고, 흰 배경·진한 글자·밑줄 링크, URL 병기와 0mm 공간 요소 없음', async ({ page, sites }) => {
    await openForPrint(page, await sites('editor-layout'));
    const s = await page.evaluate(() => {
      const style = (el, pseudo) => getComputedStyle(el, pseudo);
      const rgb = (c) => c.match(/\d+/g).slice(0, 3).map(Number);
      const main = document.querySelector('main#resume');
      return {
        screenOnly: [...document.querySelectorAll('[data-screen-only]')].map((el) => [el.className || el.tagName, style(el).display]),
        visibleControls: [...document.querySelectorAll('nav a, button, a[download]')].filter((el) => el.getClientRects().length > 0).map((el) => el.textContent.trim()),
        background: [style(document.documentElement).backgroundColor, style(document.body).backgroundColor],
        shellBackground: style(document.querySelector('.public-shell')).backgroundColor,
        color: rgb(style(main).color),
        links: [...main.querySelectorAll('a[href]')].filter((a) => a.getClientRects().length > 0).map((a) => ({ underline: style(a).textDecorationLine, after: style(a, '::after').content })),
        leads: [...main.querySelectorAll('.print-lead')].map((el) => style(el).breakInside),
        before: [...main.querySelectorAll('[data-print-block]')].map((el) => style(el, '::before').content),
      };
    });
    expect(s.screenOnly.length).toBeGreaterThanOrEqual(2);
    for (const [name, display] of s.screenOnly) expect(display, `${name}`).toBe('none');
    expect(s.visibleControls, '인쇄에 보이는 메뉴·버튼·다운로드 링크').toEqual([]);
    for (const bg of s.background) expect(['rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)']).toContain(bg);
    expect(['rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)']).toContain(s.shellBackground);
    expect(Math.max(...s.color), `본문 글자색 ${s.color}`).toBeLessThanOrEqual(64);
    expect(s.links.length).toBeGreaterThan(0);
    for (const l of s.links) {
      expect(l.underline).toContain('underline');
      expect(['none', 'normal']).toContain(l.after);
    }
    expect(s.leads.length).toBeGreaterThan(0);
    expect(new Set(s.leads)).toEqual(new Set(['avoid']));
    expect(new Set(s.before), '0mm(기본)에는 ::before 공간 요소가 없다').toEqual(new Set(['none']));
  });

  test('@page 규칙: A4 세로, 사방 14mm(CSSPageRule 선언값)', async ({ page, sites }) => {
    await openForPrint(page, await sites());
    const rules = await page.evaluate(() => {
      const found = [];
      const visit = (list) => {
        for (const rule of list) {
          if (rule instanceof CSSPageRule) {
            const st = rule.style;
            found.push({ size: st.getPropertyValue('size'), margins: ['top', 'right', 'bottom', 'left'].map((k) => st.getPropertyValue(`margin-${k}`)) });
          } else if (rule.cssRules) visit(rule.cssRules);
        }
      };
      for (const sheet of document.styleSheets) visit(sheet.cssRules);
      return found;
    });
    expect(rules).toHaveLength(1);
    // Chromium은 선언 `A4 portrait`를 기본값(portrait)을 뺀 소문자 `a4`로 직렬화한다(Chromium 160 관찰).
    expect(['a4', 'a4 portrait']).toContain(rules[0].size.toLowerCase());
    expect(rules[0].margins).toEqual(['14mm', '14mm', '14mm', '14mm']);
  });

  test('PDF 페이지 크기: 모든 페이지 A4(595×842pt ±2), preferCSSPageSize만으로', async ({ page, sites }) => {
    await openForPrint(page, await sites());
    const { pages } = await pdfOf(page);
    expect(pages.length).toBeGreaterThan(0);
    for (const p of pages) {
      expect(Math.abs(p.width - A4.width), `${p.number}쪽 폭 ${p.width}`).toBeLessThanOrEqual(2);
      expect(Math.abs(p.height - A4.height), `${p.number}쪽 높이 ${p.height}`).toBeLessThanOrEqual(2);
    }
  });

  test('print-margin: 네 모서리 표식이 PDF 가장자리에서 각각 14mm(39.7pt ±1.5)', async ({ page, sites }) => {
    await openForPrint(page, `${await sites('print-margin')}print-margin/`);
    const { pages } = await pdfOf(page);
    expect(pages).toHaveLength(1);
    const [p] = pages;
    const rect = (corner) => {
      const link = p.links.find((l) => l.url.endsWith(`/print-margin/${corner}`));
      expect(link, `${corner} 표식 링크 주석`).toBeTruthy();
      return link.rect; // [x1, y1, x2, y2], PDF 좌표(왼쪽 아래 원점)
    };
    const tl = rect('top-left');
    const tr = rect('top-right');
    const bl = rect('bottom-left');
    const br = rect('bottom-right');
    const edges = {
      left: [tl[0], bl[0]],
      right: [p.width - tr[2], p.width - br[2]],
      top: [p.height - tl[3], p.height - tr[3]],
      bottom: [bl[1], br[1]],
    };
    for (const [side, values] of Object.entries(edges)) {
      for (const v of values) expect(Math.abs(v - MARGIN_PT), `${side} ${v.toFixed(2)}pt`).toBeLessThanOrEqual(1.5);
    }
    // 텍스트 표식도 같은 페이지에서 추출된다(측정 대상 확인)
    for (const label of ['TL표식', 'TR표식', 'BL표식', 'BR표식']) expect(squash(p.text)).toContain(label);
  });

  test('resume-long: 각 인쇄 묶음의 섹션 제목·항목 제목·첫 본문이 같은 PDF 페이지에 있고 여러 장으로 이어진다', async ({ page, sites }) => {
    await openForPrint(page, await sites('resume-long'));
    const leads = (await page.evaluate(LEAD_KEYS)).filter((l) => !['profile', 'summary'].includes(l.id));
    const { pages } = await pdfOf(page);
    expect(pages.length, '긴 이력서는 3장 이상').toBeGreaterThanOrEqual(3);
    expect(leads.map((l) => l.id)).toEqual(expect.arrayContaining(['exp-long-01', 'exp-long-09', 'proj-sample-policy-rag']));
    const report = leads.map(({ id, keys }) => {
      const texts = Object.entries(keys).filter(([k]) => k !== 'meta');
      // 경력·프로젝트는 제목과 첫 본문이, 첫 항목은 섹션 제목도 필수(없으면 null로 실패)
      const missing = texts.filter(([, v]) => v === null).map(([k]) => k);
      return { id, missing, together: missing.length === 0 && sharedPages(pages, texts.map(([, v]) => v)).length > 0 };
    });
    expect(report.filter((r) => r.missing.length > 0 || !r.together), '키 누락 또는 같은 페이지에 모이지 못한 묶음').toEqual([]);
  });

  test('print-boundary: 첫 경력·첫 대표 프로젝트 묶음(섹션 제목·항목 제목·첫 본문) 앞에 시험이 페이지 경계를 두면 한 쪽에 모이고, 보호 규칙을 끄면 갈라진다', async ({ page, sites }) => {
    await openForPrint(page, await sites('print-boundary'));
    const firsts = (leads) => ['exp-', 'proj-'].map((k) => leads.find((l) => l.id.startsWith(k)));
    const [exp, proj] = firsts(await page.evaluate(LEAD_KEYS));
    expect(exp.id).toBe('exp-boundary-first');
    expect(proj.id).toBe('proj-fx-print-boundary');
    expect(proj.keys.meta, '첫 프로젝트에 선택 메타(기간·역할)가 있어도 요약을 찾는다').toBe(true);
    for (const l of [exp, proj]) {
      for (const k of ['section', 'title', 'body']) expect(l.keys[k], `${l.id} ${k}`).toEqual(expect.any(String));
    }
    expect(exp.keys.section).toBe('경력');
    expect(proj.keys.section).toBe('대표 프로젝트');
    const keysOf = (l) => [l.keys.section, l.keys.title, l.keys.body];
    // 두 묶음 앞의 페이지 경계를 각각 독립적으로 둔다(쪽 끝 남은 공간 = 제목까지는 들어가고 첫 본문 첫 줄은 절반만 들어가는 높이).
    const pins = await pinLeadsAtPageEnd(page, [exp.id, proj.id]);
    for (const p of pins) {
      expect(p.lineHeight, `${p.id} 첫 본문 줄`).toBeGreaterThan(0);
      expect(p.height, `${p.id} 경계 앞 빈 블록 높이 ${JSON.stringify(p)}`).toBeGreaterThanOrEqual(0);
      expect(p.titleBottom, `${p.id} 항목 제목은 첫 줄 위`).toBeLessThanOrEqual(p.firstLineTop);
    }
    const normal = (await pdfOf(page)).pages;
    for (const l of [exp, proj]) expect(sharedPages(normal, keysOf(l)), `${l.id} 키별 쪽 ${JSON.stringify(keysOf(l).map((k) => pagesOf(normal, k)))}`).toHaveLength(1);
    // 같은 문서·같은 경계에서 묶음 보호 규칙만 끄면 두 묶음 모두 갈라진다(시험이 둔 경계가 실제로 묶음 안에 걸린다는 근거)
    await page.addStyleTag({ content: '@media print { #resume .print-lead { break-inside: auto !important; } #resume .section-lead-title { break-after: auto !important; } }' });
    const off = (await pdfOf(page)).pages;
    for (const l of [exp, proj]) expect(sharedPages(off, keysOf(l)), `보호 없음 ${l.id} 키별 쪽 ${JSON.stringify(keysOf(l).map((k) => pagesOf(off, k)))}`).toEqual([]);
  });
});
