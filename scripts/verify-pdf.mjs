#!/usr/bin/env node
// 기본 PDF 검증(T028, FR-022 a~d, SC-003, plan §4-4).
// (a) 파일 존재·모든 페이지 A4(595×842pt ±2) (b) 한글 추출 (c) 인쇄 대상 범위 본문 일치 (d) 링크 집합 일치·해석 불가 URI 없음
// (e) 인쇄 대상 프로필 사진(figure.profile-photo > img)이 있으면 PDF 첫 쪽에 실제로 렌더링됐는지 확인(누락·다른 alt 실패).
// 인쇄 대상 범위 = HTML의 main#resume에서 [data-screen-only]·hidden·script·style을 뺀 부분.
// 본문 비교는 양쪽 모두 공백·줄바꿈을 모두 지운 문자열로 한다(PDF는 한글 단어 중간에서도 줄을 바꾸므로).
// --url-notation append이면 원본 DOM에서 각 링크 바로 뒤에 " (<공개 URL>)"을 넣은 기대 텍스트를 만든다(print.css a::after 계약).
// 종료 0 통과, 1 실패, 2 인자 오류. 보고는 stdout에 Markdown으로 쓴다.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { toPublicUrl } from './public-url.mjs';
import { readPdf } from './pdf-read.mjs';
import { DEFAULT_PUBLIC } from './check-links.mjs';

const A4 = { width: 595.28, height: 841.89, tolerance: 2 };
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '0.0.0.0']);
const HANGUL = /[가-힣]/;
export const URL_NOTATIONS = ['none', 'append'];

export const squash = (s) => s.replace(/\s+/g, '');

/**
 * HTML에서 인쇄 대상 범위의 기대 본문·링크 집합과 프로필 사진 기대값을 만든다.
 * 프로필 사진은 인쇄 대상 안 figure.profile-photo > img이며, 없으면 photo는 null이다.
 * @param {string} html
 * @param {{ publicBase: string, pageUrl?: string, urlNotation?: 'none'|'append' }} options
 * @returns {{ text: string, links: string[], photo: { alt: string, src: string } | null }}
 */
export function expectedFromHtml(html, { publicBase, pageUrl = publicBase, urlNotation = 'none' }) {
  const main = parse(html, { comment: false }).querySelector('main#resume');
  if (!main) return { text: '', links: [], photo: null };
  for (const el of main.querySelectorAll('[data-screen-only], [hidden], script, style, template')) el.remove();
  const publicOf = (href) => toPublicUrl(href, pageUrl, publicBase);
  const out = [];
  const walk = (node) => {
    if (node.nodeType === 3) {
      out.push(node.text);
      return;
    }
    for (const child of node.childNodes) walk(child);
    if (urlNotation === 'append' && node.tagName === 'A' && node.getAttribute('href') !== undefined) out.push(` (${publicOf(node.getAttribute('href'))})`);
  };
  walk(main);
  const links = [...new Set(main.querySelectorAll('a[href]').map((a) => publicOf(a.getAttribute('href'))))];
  const img = main.querySelector('.profile-photo img');
  const photo = img ? { alt: (img.getAttribute('alt') ?? '').trim(), src: img.getAttribute('src') ?? '' } : null;
  return { text: squash(out.join('')), links, photo };
}

function firstDifference(expected, actual) {
  let i = 0;
  while (i < expected.length && expected[i] === actual[i]) i += 1;
  const around = (s) => `${i > 12 ? '…' : ''}${s.slice(Math.max(0, i - 12), i + 18)}${s.length > i + 18 ? '…' : ''}`;
  return `위치 ${i}: 기대 "${around(expected)}" / PDF "${around(actual)}" (기대 ${expected.length}자, PDF ${actual.length}자)`;
}

// T027 사진 검증: A4 인쇄 CSS(@page margin 14mm, .home #resume padding-top 5px, .profile-photo 134.4px)에서
// 첫 쪽 프로필 사진 틀의 실제 위치(pt)를 계산한다.
const MM_TO_PT = 72 / 25.4;
const PHOTO_MARGIN_PT = 14 * MM_TO_PT; // 14mm = 39.685pt
const PHOTO_TOP_EXTRA_PT = 5 * 0.75; // 5px = 3.75pt
const PHOTO_FRAME_PT = 134.4 * 0.75; // 134.4px = 100.8pt
const PHOTO_SIZE_MIN = 60;
const PHOTO_SIZE_MAX = 140;
const PHOTO_POSITION_TOLERANCE = 2; // 실제 정상 틀/그림 오차(~0.61pt) 이내
const PHOTO_INSIDE_TOLERANCE = 2;
/** buildPdf가 빈 alt 프로필 사진의 인쇄용 DOM에만 넣는 기본 alt. */
export const DEFAULT_PHOTO_ALT = '프로필 사진(설명 없음)';
const normalizeAlt = (alt) => (typeof alt === 'string' ? alt.trim() : '');
const paintHasMcid = (paint, mcids) => (paint.mcids ?? []).some((m) => mcids.includes(m));

/** A4 인쇄 CSS 14mm 여백 + 첫 프로필 위 5px + 134.4px 사진 틀에서 기대되는 첫 쪽 사진 자리(pt). */
export function expectedPhotoBox(page) {
  const left = PHOTO_MARGIN_PT;
  const top = page.height - PHOTO_MARGIN_PT - PHOTO_TOP_EXTRA_PT;
  return { left, right: left + PHOTO_FRAME_PT, bottom: top - PHOTO_FRAME_PT, top };
}

/** 프로필 사진이 놓이는 상단 왼쪽 정사각형 자리인지 확인한다(A4 인쇄 CSS 기준 실제 위치·크기). */
function isPhotoSlot(bbox, page) {
  if (!bbox) return false;
  const width = bbox.right - bbox.left;
  const height = bbox.top - bbox.bottom;
  if (width < PHOTO_SIZE_MIN || width > PHOTO_SIZE_MAX || height < PHOTO_SIZE_MIN || height > PHOTO_SIZE_MAX) return false;
  const aspect = width / height;
  if (aspect < 0.8 || aspect > 1.25) return false;
  return boxInside(bbox, expectedPhotoBox(page), PHOTO_POSITION_TOLERANCE);
}

const unionBox = (boxes) => ({
  left: Math.min(...boxes.map((b) => b.left)),
  right: Math.max(...boxes.map((b) => b.right)),
  bottom: Math.min(...boxes.map((b) => b.bottom)),
  top: Math.max(...boxes.map((b) => b.top)),
});

const boxInside = (inner, outer, tolerance) =>
  inner.left >= outer.left - tolerance && inner.right <= outer.right + tolerance && inner.bottom >= outer.bottom - tolerance && inner.top <= outer.top + tolerance;

/** paint가 프로필 사진 자리(실제 사진 틀 또는 A4 CSS 기대 자리) 안에 그려졌는지 확인한다. */
function paintInPhotoPosition(paint, frame, page) {
  if (!paint?.bbox) return false;
  return frame ? boxInside(paint.bbox, frame.bbox, PHOTO_INSIDE_TOLERANCE) : boxInside(paint.bbox, expectedPhotoBox(page), PHOTO_POSITION_TOLERANCE);
}

/** 빈 alt 태그 PDF에서 figure.profile-photo 바깥 Figure의 배경·테두리 paint 상자로 사진 틀을 찾는다. */
function findPhotoFrame(figures, paints, page) {
  for (const figure of figures) {
    if (normalizeAlt(figure.alt) !== '') continue;
    const mcids = figure.mcids ?? [];
    if (mcids.length === 0) continue;
    const own = paints.filter((p) => paintHasMcid(p, mcids) && p.bbox);
    if (own.length === 0) continue;
    const bbox = unionBox(own.map((p) => p.bbox));
    if (isPhotoSlot(bbox, page)) return { mcids, bbox };
  }
  return null;
}

/**
 * HTML이 기대하는 프로필 사진이 PDF 첫 쪽에 실제로 그려졌는지 확인한다.
 * - 태그 PDF + 비어 있지 않은 alt: 같은 alt의 Figure 표식(MCID) 안에 프로필 사진 위치(틀·상단 왼쪽 슬롯)의 paint(raster·vector)가 있어야 통과.
 *   표식만 있거나 사진이 다른 위치에만 그려지면 실패.
 * - 태그 PDF + 빈 alt: buildPdf 기본 alt Figure가 프로필 사진 위치에 그려졌는지 확인한다.
 *   이전 빈 alt PDF 호환으로 사진 틀 안의 사진 크기 레거시 raster paint만 인정하고, Figure 없는 비표식 vector는 실패한다.
 * - untagged PDF: 구조 트리가 없으므로 상단 왼쪽 사진 자리의 raster paint만 확인한다(untagged vector는 확인 불가로 실패).
 */
function checkPhoto(expectedPhoto, pages, fail) {
  if (!expectedPhoto) return;
  const page = pages[0];
  if (!page) return;
  const expectedAlt = normalizeAlt(expectedPhoto.alt);
  const figures = Array.isArray(page.figures) ? page.figures : [];
  const paints = Array.isArray(page.paints) ? page.paints : [];
  const tagged = page.tagged === true;
  const frame = tagged ? findPhotoFrame(figures, paints, page) : null;
  const figureDrawn = (figure) => paints.some((p) => paintHasMcid(p, figure.mcids ?? []) && paintInPhotoPosition(p, frame, page));

  if (tagged && expectedAlt !== '') {
    const matching = figures.filter((figure) => normalizeAlt(figure.alt) === expectedAlt);
    if (matching.length > 0) {
      if (matching.some(figureDrawn)) return;
      fail('photo-missing', `PDF Figure(alt "${expectedAlt}")가 프로필 사진 위치에 렌더링되지 않았습니다.`, 1);
      return;
    }
    const other = figures.find((figure) => normalizeAlt(figure.alt) !== '' && figureDrawn(figure));
    if (other) {
      fail('photo-mismatch', `PDF 사진의 alt "${normalizeAlt(other.alt)}"가 HTML 기대 alt "${expectedAlt}"와 다릅니다.`, 1);
      return;
    }
    fail('photo-missing', `PDF에서 HTML 프로필 사진(alt "${expectedAlt}")의 Figure를 찾지 못했습니다.`, 1);
    return;
  }

  if (tagged) {
    const defaults = figures.filter((figure) => normalizeAlt(figure.alt) === DEFAULT_PHOTO_ALT);
    if (defaults.length > 0) {
      if (defaults.some(figureDrawn)) return;
      fail('photo-missing', 'PDF 기본 alt 프로필 사진 Figure가 프로필 사진 위치에 렌더링되지 않았습니다.', 1);
      return;
    }
    if (frame) {
      const inside = paints.filter((p) => !paintHasMcid(p, frame.mcids) && p.bbox && boxInside(p.bbox, frame.bbox, PHOTO_INSIDE_TOLERANCE));
      const altFigure = figures.find(
        (figure) => normalizeAlt(figure.alt) !== '' && (figure.mcids ?? []).some((m) => inside.some((p) => (p.mcids ?? []).includes(m))),
      );
      if (altFigure) {
        fail('photo-mismatch', `HTML 사진 alt는 비어 있으나 PDF Figure alt "${normalizeAlt(altFigure.alt)}"가 있습니다.`, 1);
        return;
      }
      // 이전 빈 alt PDF 호환: 식별 가능한 레거시 raster만 인정한다.
      // Figure 없는 비표식 vector는 사용자 승인(strict_current_output, BATCH-032)에 따라 사진 증거 부족으로 실패 처리한다.
      const legacyRaster = inside.some((p) => p.kind === 'raster' && (p.mcids ?? []).length === 0 && isPhotoSlot(p.bbox, page));
      if (legacyRaster) return;
      fail('photo-missing', 'PDF 프로필 사진 틀 안에 렌더링된 사진이 없습니다(빈 alt).', 1);
      return;
    }
  }

  if (paints.some((p) => p.kind === 'raster' && isPhotoSlot(p.bbox, page))) return;
  fail(
    'photo-missing',
    tagged
      ? 'PDF에서 프로필 사진 렌더링을 확인하지 못했습니다(빈 alt 사진 틀과 상단 raster paint 없음).'
      : 'PDF에 구조 트리가 없어 상단 프로필 자리의 raster paint로만 확인합니다: 해당 paint가 없습니다(untagged vector 사진은 확인 불가).',
    1,
  );
}

/**
 * @param {{ text: string, links: string[], photo?: { alt: string, src: string } | null }} expected expectedFromHtml 결과
 * @param {{ pages: { width: number, height: number, text: string, links: { url: string }[], tagged?: boolean, figures?: { alt: string | null, mcids: number[] }[], paints?: { kind: string, mcids: number[], bbox: object | null }[] }[] }} pdf readPdf 결과
 * @param {{ publicBase: string }} options
 * @returns {{ ok: boolean, failures: { code: string, page?: number, detail: string }[] }}
 */
export function comparePdf(expected, pdf, { publicBase }) {
  const failures = [];
  const fail = (code, detail, page) => failures.push({ code, ...(page ? { page } : {}), detail });
  if (pdf.pages.length === 0) fail('no-pages', 'PDF에 페이지가 없습니다.');
  pdf.pages.forEach((p, i) => {
    if (Math.abs(p.width - A4.width) > A4.tolerance || Math.abs(p.height - A4.height) > A4.tolerance) {
      fail('page-size', `${Math.round(p.width)}×${Math.round(p.height)}pt (A4 595×842pt ±2 아님)`, i + 1);
    }
  });
  const actual = squash(pdf.pages.map((p) => p.text).join(''));
  if (HANGUL.test(expected.text) && !HANGUL.test(actual)) fail('no-hangul', 'PDF에서 한글 텍스트를 추출하지 못했습니다.');
  if (actual !== expected.text) fail('text-mismatch', firstDifference(expected.text, actual));

  const pub = new URL(publicBase);
  const pdfLinks = [...new Set(pdf.pages.flatMap((p) => p.links.map((l) => l.url)))];
  if (expected.links.length > 0 && pdfLinks.length === 0) fail('no-links', 'PDF에 링크 주석이 없습니다.');
  for (const url of pdfLinks) {
    let u;
    try {
      u = new URL(url);
    } catch {
      continue;
    }
    if (LOCAL_HOSTS.has(u.hostname)) fail('local-link', url);
    else if (u.origin === pub.origin && !u.pathname.startsWith(pub.pathname)) fail('bad-prefix', url);
  }
  // 해석 불가 URI 주석(pdf.js unsafeUrl): 정상 링크가 모두 있어도 실패(fix-005 F-002). 문서 안 이동 주석은 대상 아님.
  pdf.pages.forEach((p, i) => { for (const l of p.invalidLinks ?? []) fail('invalid-link', l.unsafeUrl, i + 1); });
  for (const url of expected.links) if (!pdfLinks.includes(url)) fail('missing-link', url);
  for (const url of pdfLinks) if (!expected.links.includes(url)) fail('extra-link', url);
  checkPhoto(expected.photo, pdf.pages, fail);
  return { ok: failures.length === 0, failures };
}

/**
 * @param {{ pdf: string, html: string, publicBase?: string, urlNotation?: 'none'|'append' }} options
 */
export async function verifyPdf({ pdf, html, publicBase = DEFAULT_PUBLIC, urlNotation = 'none' }) {
  if (!existsSync(pdf)) return { ok: false, pages: 0, failures: [{ code: 'missing-file', detail: pdf }] };
  const expected = expectedFromHtml(readFileSync(html, 'utf8'), { publicBase, urlNotation });
  const model = await readPdf(pdf);
  return { ...comparePdf(expected, model, { publicBase }), pages: model.pages.length };
}

export function formatReport(result) {
  const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const lines = ['## 기본 PDF 검증', ''];
  lines.push(`PDF ${result.pages ?? '-'}쪽, 실패 ${result.failures.length}건${result.ok ? '(통과)' : ''}.`);
  if (result.failures.length > 0) {
    lines.push('', '| 코드 | 쪽 | 내용 |', '|---|---|---|');
    for (const f of result.failures) lines.push(`| ${f.code} | ${f.page ?? '-'} | ${cell(f.detail)} |`);
  }
  return `${lines.join('\n')}\n`;
}

export function parseArgs(argv) {
  const args = { publicBase: DEFAULT_PUBLIC, urlNotation: 'none' };
  const keys = { '--pdf': 'pdf', '--html': 'html', '--public': 'publicBase', '--url-notation': 'urlNotation' };
  for (let i = 0; i < argv.length; i += 2) {
    if (!keys[argv[i]] || argv[i + 1] === undefined) throw new Error(`알 수 없는 인자 또는 값 없음: ${argv[i]}`);
    args[keys[argv[i]]] = argv[i + 1];
  }
  if (!args.pdf || !args.html) throw new Error('--pdf <PDF>와 --html <홈 HTML>이 필요합니다.');
  if (!URL_NOTATIONS.includes(args.urlNotation)) throw new Error(`--url-notation은 ${URL_NOTATIONS.join('|')} 중 하나입니다.`);
  if (!existsSync(args.html)) throw new Error(`HTML 파일이 없습니다: ${args.html}`);
  new URL(args.publicBase);
  return args;
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`verify-pdf: ${err.message}\n사용법: node scripts/verify-pdf.mjs --pdf _site/resume.pdf --html _site/index.html [--public ${DEFAULT_PUBLIC}] [--url-notation none|append]`);
    process.exit(2);
  }
  const result = await verifyPdf(args);
  console.log(formatReport(result));
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
