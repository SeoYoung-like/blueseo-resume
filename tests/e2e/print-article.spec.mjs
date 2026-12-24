// T025·T026: r5 인쇄 출력 PDF 검증(FR-030·031, US4 AS3·4, SC-005 중 자동 부분).
// 실제 Chromium 인쇄 에뮬레이션 + page.pdf(preferCSSPageSize) → pdfjs로 쪽·텍스트·이미지 위치를 측정한다.
// 확인: A4 세로·사방 14mm·첫 프로필 위 5px·사진(134.4px, 이름 왼쪽, 이미지가 실제로 그려짐), 한 장에 들어가는 article의 통째 이동,
// 한 장보다 긴 article의 이어짐과 빈 장 없음, 섹션 제목·항목 제목·첫 본문의 같은 쪽 배치.
// 쪽 경계는 시험이 강제 쪽나눔 빈 블록으로 통제한다(print-default.spec.mjs의 pinLeadsAtPageEnd와 같은 이유: 글꼴·OS별 줄바꿈 차이).
import { test, expect } from './support/site.mjs';
import { readPdf } from '../../scripts/pdf-read.mjs';
import { readPdfImages } from './support/pdf-images.mjs';
import { buildPdf } from '../../scripts/build-pdf.mjs';
import { verifyPdf } from '../../scripts/verify-pdf.mjs';
import { siteDir, PUBLIC_BASE } from './support/site.mjs';
import path from 'node:path';

const PT = 72 / 96; // CSS px → pt
const MM_PT = 72 / 25.4;
const A4 = { width: 595.28, height: 841.89 };
const MARGIN_PT = 14 * MM_PT; // 39.69pt
// 사진 틀(figure)은 1px 테두리를 포함해 134.4px이고, 그 안의 이미지는 132.4px다(site.css .profile-photo, D2 시안과 같다).
const PHOTO_FRAME_PX = 134.4;
const PHOTO_PT = (PHOTO_FRAME_PX - 2) * PT; // 99.3pt: PDF에 그려지는 이미지
const BORDER_PT = 1 * PT;
const FIVE_PX_PT = 5 * PT; // 3.75pt
const PAGE_AREA_PX = { width: ((210 - 28) / 25.4) * 96, height: ((297 - 28) / 25.4) * 96 };
const squash = (s) => s.replace(/\s+/g, '');

async function openForPrint(page, url) {
  await page.goto(url);
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: Math.ceil(PAGE_AREA_PX.width), height: 900 });
  const faces = await page.evaluate(async () => {
    const loaded = await document.fonts.load('16px "Pretendard Variable"', '홍길동 경력 2024.03–2024.12');
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r; }))));
    return loaded.map((f) => ({ family: f.family.replace(/["']/g, ''), status: f.status }));
  });
  expect(faces.length, '인쇄 글자에 맞는 FontFace').toBeGreaterThan(0);
  for (const f of faces) expect(f).toEqual({ family: 'Pretendard Variable', status: 'loaded' });
}

const pdfBytes = (page) => page.pdf({ preferCSSPageSize: true, printBackground: true });
const pagesWith = (pages, key) => pages.filter((p) => squash(p.text).includes(squash(key))).map((p) => p.number);
/** 한 줄을 이루는 제목(섹션 제목처럼 본문에도 나올 수 있는 낱말)은 텍스트 조각이 정확히 같은 쪽만 센다. */
const pagesWithHeading = (pages, text) => pages.filter((p) => p.items.some((it) => it.str.trim() === text)).map((p) => p.number);

/** 항목(article)의 시험 키: 섹션 제목(첫 항목만)·항목 제목·첫 본문·마지막 문장. */
async function articleKeys(page, id) {
  return page.evaluate((blockId) => {
    const lead = document.querySelector(`main#resume [data-print-block="${blockId}"]`);
    const article = lead.closest('article');
    const text = (el) => (el ? el.innerText.trim() : null);
    const paragraphs = [...article.querySelectorAll('p')];
    return {
      section: text(lead.querySelector('h2')),
      title: text(lead.querySelector('h3')),
      first: text(lead.querySelector('.work-first li, p.work-first, :scope > h3 ~ p:not(.project-meta)')),
      last: text([...article.querySelectorAll('.work-notes p:not(.muted)')].at(-1) ?? paragraphs.at(-1)),
    };
  }, id);
}

/**
 * article 앞에 강제 쪽나눔 빈 블록을 두고, 쪽에 남는 공간이 "첫 묶음(.print-lead)은 들어가고 그 뒤 첫 줄은 절반만 들어가는" 높이가 되게 맞춘다.
 * 보호 규칙이 있으면 article 전체가 다음 쪽으로, 없으면 묶음은 이 쪽·나머지는 다음 쪽이 된다.
 */
async function pinArticleAtPageEnd(page, id) {
  return page.evaluate(({ blockId, area }) => {
    const lead = document.querySelector(`main#resume [data-print-block="${blockId}"]`);
    const article = lead.closest('article');
    const spacer = document.createElement('div');
    spacer.setAttribute('data-test-page-boundary', blockId);
    spacer.style.cssText = 'break-before: page; height: 0; margin: 0; padding: 0; border: 0;';
    // 쪽나눔 블록은 구역(section) 앞에 둔다. 구역의 첫 자식으로 넣으면 Chromium이 구역 위 여백(34px)을 새 쪽 맨 위에 다시 그려
    // 남은 공간 계산이 어긋나고, 첫 항목이 :first-child 구분선 규칙에서 빠진다(시험 장치 효과이며 실제 쪽 넘김과 다르다).
    article.closest('section').before(spacer);
    const top = spacer.getBoundingClientRect().top;
    const rest = lead.nextElementSibling;
    const range = document.createRange();
    range.selectNodeContents(rest.querySelector('li') ?? rest);
    const line = range.getClientRects()[0];
    const leadBottom = lead.getBoundingClientRect().bottom - top;
    const restTop = line.top - top;
    const height = area - restTop - line.height / 2;
    spacer.style.height = `${height}px`;
    return { height, leadBottom, restTop, lineHeight: line.height, articleHeight: article.getBoundingClientRect().height };
  }, { blockId: id, area: PAGE_AREA_PX.height });
}

/**
 * 쪽 경계를 "제목은 들어가고 첫 본문 줄은 절반만 들어가는" 자리에 놓는다(.print-lead 안에서 쪽이 바뀐다).
 * 쪽나눔 블록에는 글자를 넣어 그 쪽이 빈 장이 되지 않게 한다(시험 장치가 빈 장을 만들지 않는다).
 * 구역의 첫 항목이 아니면 항목 바로 앞에, 첫 항목이면 구역 앞에 둔다(구역 위 여백이 새 쪽 위로 다시 그려지는 효과를 피한다).
 */
async function pinInsideLead(page, id) {
  return page.evaluate(({ blockId, area }) => {
    const lead = document.querySelector(`main#resume [data-print-block="${blockId}"]`);
    const article = lead.closest('article');
    const spacer = document.createElement('div');
    spacer.setAttribute('data-test-page-boundary', blockId);
    spacer.style.cssText = 'break-before: page; margin: 0; padding: 0; border: 0;';
    spacer.innerHTML = '<p style="margin:0;font-size:10px;line-height:12px">TESTPAGEFILLER</p>';
    (article.previousElementSibling ? article : article.closest('section')).before(spacer);
    spacer.style.height = '0px';
    const top = spacer.getBoundingClientRect().top;
    const body = lead.querySelector('.work-first li');
    const range = document.createRange();
    range.selectNodeContents(body);
    const line = range.getClientRects()[0];
    const titleBottom = lead.querySelector('h3').getBoundingClientRect().bottom - top;
    const bodyLineTop = line.top - top;
    const leadHeight = lead.getBoundingClientRect().height;
    const height = area - bodyLineTop - line.height / 2;
    spacer.style.height = `${height}px`;
    return { height, titleBottom, bodyLineTop, lineHeight: line.height, leadHeight };
  }, { blockId: id, area: PAGE_AREA_PX.height });
}

test.describe('사진·첫 프로필 5px·14mm (print-article: 사진 있음)', () => {
  test('PDF 1쪽에 사진이 그려진다: 사진 틀 134.4px(이미지 132.4px), 왼쪽 14mm·위 14mm+5px, 이름은 사진 오른쪽', async ({ page, sites }) => {
    await openForPrint(page, await sites('print-article'));
    const bytes = await pdfBytes(page);
    const pages = await readPdfImages(bytes);
    const first = pages[0].images;
    expect(first.length, '1쪽에 그려진 이미지').toBe(1);
    expect(pages.slice(1).flatMap((p) => p.images), '사진은 첫 쪽에만').toEqual([]);
    const [img] = first;
    expect(Math.abs(img.width - PHOTO_PT), `사진 폭 ${img.width.toFixed(2)}pt`).toBeLessThanOrEqual(0.8);
    expect(Math.abs(img.height - PHOTO_PT), `사진 높이 ${img.height.toFixed(2)}pt`).toBeLessThanOrEqual(0.8);
    // 이미지는 사진 틀의 1px 테두리 안쪽에서 시작한다.
    expect(Math.abs(img.left - (MARGIN_PT + BORDER_PT)), `왼쪽 14mm + 테두리: ${img.left.toFixed(2)}pt`).toBeLessThanOrEqual(0.8);
    const fromTop = A4.height - img.top;
    const expectedTop = MARGIN_PT + FIVE_PX_PT + BORDER_PT;
    expect(Math.abs(fromTop - expectedTop), `위쪽 14mm + 5px + 테두리 = ${expectedTop.toFixed(2)}pt, 실제 ${fromTop.toFixed(2)}pt`).toBeLessThanOrEqual(0.8);
    const text = await readPdf(bytes);
    const name = text.pages[0].items.find((it) => it.str.includes('홍길동'));
    expect(name, '이름 텍스트').toBeTruthy();
    expect(name.x, '이름은 사진 틀 오른쪽(테두리 + 24px 간격)').toBeGreaterThanOrEqual(img.right + BORDER_PT + 24 * PT - 1.2);
  });

  test('사진이 없는 기본 원고의 PDF에는 이미지가 없고 이름이 본문 왼쪽 끝에서 시작한다', async ({ page, sites }) => {
    await openForPrint(page, await sites());
    const bytes = await pdfBytes(page);
    expect((await readPdfImages(bytes)).flatMap((p) => p.images)).toEqual([]);
    const name = (await readPdf(bytes)).pages[0].items.find((it) => it.str.includes('홍길동'));
    expect(Math.abs(name.x - MARGIN_PT), `이름 왼쪽 ${name.x.toFixed(2)}pt`).toBeLessThanOrEqual(1.5);
  });

  test('첫 프로필 위 5px: 같은 문서에서 시작 패딩만 없앤 PDF보다 첫 줄이 3.75pt 아래에 있다(첫 쪽에만)', async ({ page, sites }) => {
    await openForPrint(page, await sites());
    const top = async (p) => (await readPdf(await pdfBytes(p))).pages[0].items.find((it) => it.str.includes('홍길동')).y;
    const withPad = await top(page);
    await page.addStyleTag({ content: '@media print { #resume { padding-block-start: 0 !important; } }' });
    const withoutPad = await top(page);
    expect(Math.abs(withoutPad - withPad - FIVE_PX_PT), `차이 ${(withoutPad - withPad).toFixed(2)}pt`).toBeLessThanOrEqual(0.6);
  });

  test('A4 세로: print-article 모든 쪽이 595×842pt(±2)이고 여러 쪽이다', async ({ page, sites }) => {
    await openForPrint(page, await sites('print-article'));
    const { pages } = await readPdf(await pdfBytes(page));
    expect(pages.length).toBeGreaterThanOrEqual(3);
    for (const p of pages) {
      expect(Math.abs(p.width - A4.width), `${p.number}쪽 폭`).toBeLessThanOrEqual(2);
      expect(Math.abs(p.height - A4.height), `${p.number}쪽 높이`).toBeLessThanOrEqual(2);
    }
  });
});

test.describe('한 장에 들어가는 article', () => {
  test('쪽 끝에 걸리면 섹션 제목·항목 제목·첫 본문·마지막 문장이 모두 다음 쪽 한곳에 모이고, 보호를 끄면 갈라진다', async ({ page, sites }) => {
    await openForPrint(page, await sites('print-article'));
    const keys = await articleKeys(page, 'exp-article-fit');
    for (const k of ['section', 'title', 'first', 'last']) expect(keys[k], `키 ${k}`).toEqual(expect.any(String));
    expect(keys.section).toBe('경력');
    const pin = await pinArticleAtPageEnd(page, 'exp-article-fit');
    expect(pin.articleHeight, '이 항목은 한 쪽(269mm)보다 짧다').toBeLessThan(PAGE_AREA_PX.height);
    expect(pin.leadBottom, '첫 묶음은 남은 공간에 들어간다').toBeLessThanOrEqual(pin.restTop);
    expect(pin.height, `경계 앞 빈 블록 높이 ${JSON.stringify(pin)}`).toBeGreaterThan(0);
    const where = (pages) => [pagesWithHeading(pages, keys.section), pagesWith(pages, keys.title), pagesWith(pages, keys.first), pagesWith(pages, keys.last)];

    const protectedPages = (await readPdf(await pdfBytes(page))).pages;
    const together = where(protectedPages);
    expect(new Set(together.flat()).size, `키별 쪽(섹션 제목·항목 제목·첫 본문·마지막 문장) ${JSON.stringify(together)}`).toBe(1);
    expect(together.every((n) => n.length === 1)).toBe(true);

    await page.addStyleTag({ content: '@media print { #resume :is(article, .profile) { break-inside: auto !important; } }' });
    const off = (await readPdf(await pdfBytes(page))).pages;
    const split = where(off);
    expect(new Set(split.flat()).size, `article 보호 없음: 키별 쪽 ${JSON.stringify(split)}`).toBeGreaterThan(1);
  });

  test('다음 쪽으로 옮겨진 article은 구분선(섹션 위 2px 선)과 함께 움직인다: 첫 항목의 선 아래에 제목이 이어진다', async ({ page, sites }) => {
    await openForPrint(page, await sites('print-article'));
    const geometry = await page.evaluate(() => {
      const lead = document.querySelector('[data-print-block="exp-article-fit"]');
      const article = lead.closest('article');
      const cs = getComputedStyle(lead);
      return { inArticle: article.contains(lead), borderTop: cs.borderTopWidth, ruleInsideArticle: article.getBoundingClientRect().top <= lead.getBoundingClientRect().top + 0.5 };
    });
    expect(geometry).toEqual({ inArticle: true, borderTop: '2px', ruleInsideArticle: true });
  });
});

test.describe('한 장보다 긴 article', () => {
  test('내용이 끝까지 이어지고(48개 문장 순서대로), 빈 장이 없으며, 제목과 첫 본문은 같은 쪽이다', async ({ page, sites }) => {
    await openForPrint(page, await sites('print-article'));
    const keys = await articleKeys(page, 'exp-article-long');
    const info = await page.evaluate(() => document.querySelector('[data-print-block="exp-article-long"]').closest('article').getBoundingClientRect().height);
    expect(info, '이 항목은 한 쪽(269mm)보다 길다').toBeGreaterThan(PAGE_AREA_PX.height);
    const { pages } = await readPdf(await pdfBytes(page));
    expect(pages.length).toBeGreaterThanOrEqual(4);
    for (const p of pages) expect(p.text.trim().length, `${p.number}쪽 텍스트(빈 장 없음)`).toBeGreaterThan(0);
    const joined = squash(pages.map((p) => p.text).join(''));
    let cursor = -1;
    for (let i = 1; i <= 48; i += 1) {
      const key = squash(`fixture 긴 항목 ${String(i).padStart(2, '0')}:`);
      const at = joined.indexOf(key, cursor + 1);
      expect(at, `${key} 순서대로 출력`).toBeGreaterThan(cursor);
      cursor = at;
    }
    expect(joined).toContain(squash(keys.last));
    expect(pagesWith(pages, keys.title).length, '제목은 한 쪽에').toBe(1);
    const titlePage = pagesWith(pages, keys.title)[0];
    expect(pagesWith(pages, keys.first), '첫 본문은 제목과 같은 쪽').toEqual([titlePage]);
    expect(pagesWith(pages, keys.last)[0], '마지막 문장은 제목보다 뒤 쪽').toBeGreaterThan(titlePage);
  });

  test('쪽 경계가 제목과 첫 본문 사이(첫 본문 줄 중간)에 걸려도 둘은 같은 쪽에 남는다: .print-lead 규칙만으로도 지켜지고, 둘 다 끄면 갈라진다', async ({ page, sites }) => {
    await openForPrint(page, await sites('print-article'));
    const keys = await articleKeys(page, 'exp-article-long');
    const pin = await pinInsideLead(page, 'exp-article-long');
    expect(pin.titleBottom, `제목은 경계 안쪽에 들어간다 ${JSON.stringify(pin)}`).toBeLessThan(pin.bodyLineTop);
    expect(pin.leadHeight, '묶음은 한 쪽보다 훨씬 작다').toBeLessThan(PAGE_AREA_PX.height / 3);
    expect(pin.height, '경계 앞 블록 높이').toBeGreaterThan(0);

    const pagesOf = async () => (await readPdf(await pdfBytes(page))).pages;
    const where = (pages) => ({ filler: pagesWith(pages, 'TESTPAGEFILLER'), title: pagesWith(pages, keys.title), first: pagesWith(pages, keys.first) });
    const together = (w) => w.title.length === 1 && w.first.length === 1 && w.title[0] === w.first[0];

    // 1) 기본 보호(article·.print-lead·h2)가 모두 켜진 상태: 빈 장 없이 제목과 첫 본문이 같은 쪽, 경계 앞 쪽(시험 블록)이 아니라 다음 쪽.
    const on = await pagesOf();
    for (const p of on) expect(p.text.trim().length, `${p.number}쪽 텍스트(빈 장 없음)`).toBeGreaterThan(0);
    const wOn = where(on);
    expect(wOn.filler.length).toBe(1);
    expect(together(wOn), `보호 켬 ${JSON.stringify(wOn)}`).toBe(true);
    expect(wOn.title[0], '묶음 전체가 경계 앞 쪽이 아니라 다음 쪽으로 옮겨졌다').toBeGreaterThan(wOn.filler[0]);

    // 2) article 보호만 끄면 .print-lead(와 h2) 규칙이 혼자 제목과 첫 본문을 같은 쪽에 둔다.
    await page.addStyleTag({ content: '@media print { #resume article { break-inside: auto !important; } }', });
    const wLeadOnly = where(await pagesOf());
    expect(together(wLeadOnly), `.print-lead 규칙만 ${JSON.stringify(wLeadOnly)}`).toBe(true);
    expect(wLeadOnly.title[0]).toBeGreaterThan(wLeadOnly.filler[0]);

    // 3) 둘 다 끄면(감도 증명) 제목은 경계 앞 쪽에 남고 첫 본문은 다음 쪽으로 가 갈라진다.
    await page.addStyleTag({ content: '@media print { #resume .print-lead { break-inside: auto !important; } #resume h2 { break-after: auto !important; } }' });
    const wOff = where(await pagesOf());
    expect(together(wOff), `보호 모두 끔 ${JSON.stringify(wOff)}`).toBe(false);
    expect(wOff.title[0], '보호가 없으면 제목은 경계 앞 쪽에 남는다').toBe(wOff.filler[0]);
    expect(wOff.first[0]).toBeGreaterThan(wOff.filler[0]);
  });

  test('긴 항목 뒤의 짧은 항목도 이어서 출력된다', async ({ page, sites }) => {
    await openForPrint(page, await sites('print-article'));
    const { pages } = await readPdf(await pdfBytes(page));
    const tail = await articleKeys(page, 'exp-article-tail');
    expect(pagesWith(pages, tail.title).length).toBe(1);
    expect(pagesWith(pages, tail.first)).toEqual(pagesWith(pages, tail.title));
  });
});

test.describe('같은 커밋의 기본 PDF(build-pdf): 사진 로드 후 생성·검증', () => {
  test('print-article: build-pdf가 사진을 로드한 뒤 PDF를 만들고 verify-pdf가 통과한다(이미지 1개, A4)', async ({ sites, browser }, testInfo) => {
    const out = testInfo.outputPath('print-article.pdf');
    await buildPdf({ url: await sites('print-article'), publicBase: PUBLIC_BASE, out, browser });
    const verdict = await verifyPdf({ pdf: out, html: path.join(siteDir('print-article'), 'index.html'), publicBase: PUBLIC_BASE });
    expect(verdict.failures).toEqual([]);
    const { readFileSync } = await import('node:fs');
    const images = (await readPdfImages(readFileSync(out))).flatMap((p) => p.images);
    expect(images.length, 'build-pdf PDF에 사진이 그려짐').toBe(1);
    expect(Math.abs(images[0].width - PHOTO_PT)).toBeLessThanOrEqual(0.8);
  });
  test('이력서 이미지를 불러오지 못하면(profile-photo-remote: 닿지 않는 https 주소) build-pdf가 PDF를 만들지 않고 실패한다', async ({ sites, browser }, testInfo) => {
    const out = testInfo.outputPath('remote-photo.pdf');
    await expect(buildPdf({ url: await sites('profile-photo-remote'), publicBase: PUBLIC_BASE, out, browser }))
      .rejects.toThrow(/이력서 이미지를 불러오지 못했습니다.*example\.invalid\/profile\.png/);
    const { existsSync } = await import('node:fs');
    expect(existsSync(out), '실패하면 PDF 파일을 남기지 않는다').toBe(false);
  });
});
