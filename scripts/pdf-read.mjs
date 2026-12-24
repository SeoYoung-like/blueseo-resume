// PDF 읽기(공용): 페이지마다 크기(pt), 텍스트, 링크 주석, 사진 검증용 그림 증거를 꺼낸다. verify-pdf.mjs와 인쇄 E2E가 함께 쓴다.
// pdfjs-dist 6.5.438의 Node용 legacy ESM 빌드(`pdfjs-dist/legacy/build/pdf.mjs`)를 쓴다. 글꼴 렌더링이 필요 없으므로
// 텍스트 추출만 하고 eval·시스템 글꼴을 끈다.
// 그림 증거(T027): 태그 PDF의 Figure(역할·alt·MCID)와 연산 목록의 실제 paint(raster 이미지·vector 경로)를
// 표식(MCID)과 페이지 좌표 상자(pt, 왼쪽 아래 원점)로 기록한다. 태그 없는 PDF는 tagged=false, figures=[], paints만 채운다.
import { readFileSync } from 'node:fs';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const RASTER_OPS = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObject]);
const VECTOR_OPS = new Set([OPS.fill, OPS.eoFill, OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);

const multiply = (m, n) => [
  m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
];

/** 단위 사각형(또는 경로 minMax)을 현재 변환으로 페이지 좌표 상자에 옮긴다. */
function transformBox(ctm, [x0, y0, x1, y1]) {
  const xs = [];
  const ys = [];
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    xs.push(ctm[0] * x + ctm[2] * y + ctm[4]);
    ys.push(ctm[1] * x + ctm[3] * y + ctm[5]);
  }
  return { left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys) };
}

/** 구조 트리의 Figure마다 alt와 직접 내용 자식의 MCID를 모은다. */
function collectFigures(tree) {
  const figures = [];
  const visit = (node) => {
    if (!node) return;
    if (node.role === 'Figure') {
      const mcids = [];
      for (const child of node.children ?? []) {
        if (child.type !== 'content') continue;
        const match = /mc(\d+)$/.exec(child.id ?? '');
        if (match) mcids.push(Number(match[1]));
      }
      figures.push({ alt: typeof node.alt === 'string' ? node.alt : null, mcids });
    }
    for (const child of node.children ?? []) visit(child);
  };
  visit(tree);
  return figures;
}

/** 연산 목록에서 raster·vector paint의 종류, 현재 표식 MCID, 페이지 좌표 상자를 모은다. */
function collectPaints({ fnArray, argsArray }) {
  const paints = [];
  const mcStack = [];
  const ctmStack = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  for (let i = 0; i < fnArray.length; i += 1) {
    const fn = fnArray[i];
    const args = argsArray[i];
    if (fn === OPS.save) {
      ctmStack.push(ctm);
    } else if (fn === OPS.restore) {
      ctm = ctmStack.pop() ?? ctm;
    } else if (fn === OPS.transform) {
      ctm = multiply(args, ctm);
    } else if (fn === OPS.beginMarkedContentProps) {
      mcStack.push(typeof args[1] === 'number' ? args[1] : null);
    } else if (fn === OPS.beginMarkedContent) {
      mcStack.push(null);
    } else if (fn === OPS.endMarkedContent) {
      mcStack.pop();
    } else if (RASTER_OPS.has(fn)) {
      paints.push({ kind: 'raster', mcids: mcStack.filter((m) => typeof m === 'number'), bbox: transformBox(ctm, [0, 0, 1, 1]) });
    } else if (fn === OPS.constructPath) {
      if (!VECTOR_OPS.has(args[0])) continue;
      const mm = args[2];
      const bbox = mm ? transformBox(ctm, [mm[0], mm[1], mm[2], mm[3]]) : null;
      paints.push({ kind: 'vector', mcids: mcStack.filter((m) => typeof m === 'number'), bbox });
    } else if (VECTOR_OPS.has(fn)) {
      paints.push({ kind: 'vector', mcids: mcStack.filter((m) => typeof m === 'number'), bbox: null });
    }
  }
  return paints;
}

/**
 * @param {string | Uint8Array | Buffer} input PDF 경로 또는 바이트
 * 링크 주석(Link)은 셋으로 나눈다: pdf.js가 해석한 URI(`links`), URI 동작이지만 pdf.js가 해석하지 못해 `unsafeUrl`에만 남긴 것
 * (`invalidLinks`, 검증 실패 대상), 문서 안 이동(Dest·GoTo 등, `internalLinks` 수, 검증 대상 아님). 링크가 아닌 주석은 무시한다.
 * 그림 증거는 태그 PDF의 Figure 목록(`figures`: alt, mcids)과 paint 목록(`paints`: kind raster|vector, mcids, bbox)이며
 * 태그 PDF 여부는 `tagged`다. bbox는 페이지 좌표(pt, 왼쪽 아래 원점)다.
 * @returns {Promise<{ pages: { number: number, width: number, height: number, text: string, items: { str: string, x: number, y: number }[], links: { url: string, rect: number[] }[], invalidLinks: { unsafeUrl: string, rect: number[] }[], internalLinks: number, tagged: boolean, figures: { alt: string | null, mcids: number[] }[], paints: { kind: 'raster' | 'vector', mcids: number[], bbox: { left: number, right: number, bottom: number, top: number } | null }[] }[] }>}
 */
export async function readPdf(input) {
  const bytes = typeof input === 'string' ? readFileSync(input) : input;
  // pdfjs는 받은 버퍼를 넘겨받아(transfer) 비우므로 사본을 준다.
  const data = new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const task = getDocument({ data, isEvalSupported: false, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  try {
    const pages = [];
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const text = content.items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join('');
      // 위치 비교용: 텍스트 조각과 기준선 원점(PDF 좌표, 왼쪽 아래 원점)
      const items = content.items.filter((item) => 'str' in item && item.str.trim() !== '').map((item) => ({ str: item.str, x: item.transform[4], y: item.transform[5] }));
      const annotations = (await page.getAnnotations()).filter((a) => a.subtype === 'Link');
      const links = annotations.filter((a) => typeof a.url === 'string').map((a) => ({ url: a.url, rect: a.rect }));
      const invalidLinks = annotations
        .filter((a) => typeof a.url !== 'string' && typeof a.unsafeUrl === 'string')
        .map((a) => ({ unsafeUrl: a.unsafeUrl, rect: a.rect }));
      const internalLinks = annotations.length - links.length - invalidLinks.length;
      const paints = collectPaints(await page.getOperatorList());
      let tree = null;
      if (typeof page.getStructTree === 'function') {
        try {
          tree = await page.getStructTree();
        } catch {
          tree = null;
        }
      }
      pages.push({ number, width, height, text, items, links, invalidLinks, internalLinks, tagged: Boolean(tree), figures: collectFigures(tree), paints });
    }
    return { pages };
  } finally {
    await task.destroy();
  }
}
