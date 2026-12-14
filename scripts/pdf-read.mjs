// PDF 읽기(공용): 페이지마다 크기(pt), 텍스트, 링크 주석을 꺼낸다. verify-pdf.mjs와 인쇄 E2E가 함께 쓴다.
// pdfjs-dist 6.5.438의 Node용 legacy ESM 빌드(`pdfjs-dist/legacy/build/pdf.mjs`)를 쓴다. 글꼴 렌더링이 필요 없으므로
// 텍스트 추출만 하고 eval·시스템 글꼴을 끈다.
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * @param {string | Uint8Array | Buffer} input PDF 경로 또는 바이트
 * 링크 주석(Link)은 셋으로 나눈다: pdf.js가 해석한 URI(`links`), URI 동작이지만 pdf.js가 해석하지 못해 `unsafeUrl`에만 남긴 것
 * (`invalidLinks`, 검증 실패 대상), 문서 안 이동(Dest·GoTo 등, `internalLinks` 수, 검증 대상 아님). 링크가 아닌 주석은 무시한다.
 * @returns {Promise<{ pages: { number: number, width: number, height: number, text: string, items: { str: string, x: number, y: number }[], links: { url: string, rect: number[] }[], invalidLinks: { unsafeUrl: string, rect: number[] }[], internalLinks: number }[] }>}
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
      pages.push({ number, width, height, text, items, links, invalidLinks, internalLinks });
    }
    return { pages };
  } finally {
    await task.destroy();
  }
}
