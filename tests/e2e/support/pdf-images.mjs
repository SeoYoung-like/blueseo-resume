// PDF 이미지 위치 읽기(T025·T052 시험 전용). scripts/pdf-read.mjs(텍스트·링크)는 바꾸지 않고, 쪽마다 그려진 이미지의
// 경계 상자(PDF 사용자 공간, pt, 왼쪽 아래 원점)를 pdfjs 연산 목록에서 계산한다. Chromium(Skia)은 쪽 시작에 y축 뒤집기 변환을
// 넣을 수 있으므로 변환을 직접 누적하고 단위 정사각형의 네 꼭짓점이 놓인 상자를 쓴다.
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const IMAGE_OPS = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObject]);

const multiply = (m, n) => [
  m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
];

/**
 * @param {Uint8Array | Buffer} bytes PDF 바이트
 * @returns {Promise<{ number: number, images: { left: number, right: number, bottom: number, top: number, width: number, height: number }[] }[]>}
 */
export async function readPdfImages(bytes) {
  const data = new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const task = getDocument({ data, isEvalSupported: false, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  try {
    const pages = [];
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number);
      const { fnArray, argsArray } = await page.getOperatorList();
      let ctm = [1, 0, 0, 1, 0, 0];
      const stack = [];
      const images = [];
      fnArray.forEach((fn, i) => {
        if (fn === OPS.save) stack.push(ctm);
        else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
        else if (fn === OPS.transform) ctm = multiply(argsArray[i], ctm);
        else if (IMAGE_OPS.has(fn)) {
          const xs = [];
          const ys = [];
          for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            xs.push(ctm[0] * x + ctm[2] * y + ctm[4]);
            ys.push(ctm[1] * x + ctm[3] * y + ctm[5]);
          }
          const left = Math.min(...xs);
          const right = Math.max(...xs);
          const bottom = Math.min(...ys);
          const top = Math.max(...ys);
          images.push({ left, right, bottom, top, width: right - left, height: top - bottom });
        }
      });
      pages.push({ number, images });
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
