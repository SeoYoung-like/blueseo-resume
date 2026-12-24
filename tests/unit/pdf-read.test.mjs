// fix-005 F-002: PDF 링크 주석 추출. 시험이 직접 조립한 무해한 1쪽 PDF(글꼴·스크립트 없음)를 pdfjs로 읽는다.
// 좋은 URI, pdf.js가 해석하지 못해 unsafeUrl에만 남기는 URI, 문서 안 이동(Dest·GoTo), 링크가 아닌 주석(Text)을 섞는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPdf } from '../../scripts/pdf-read.mjs';

/** 객체 목록으로 xref가 맞는 PDF 바이트를 만든다. */
function makePdf(objects) {
  let out = '%PDF-1.7\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const MIXED = makePdf([
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << >> /Contents 9 0 R /Annots [4 0 R 5 0 R 6 0 R 7 0 R 8 0 R] >>',
  '<< /Type /Annot /Subtype /Link /Rect [40 760 200 780] /Border [0 0 0] /A << /S /URI /URI (https://seoyoung-like.github.io/blueseo-resume/projects/alpha/) >> >>',
  '<< /Type /Annot /Subtype /Link /Rect [40 730 200 750] /Border [0 0 0] /A << /S /URI /URI (relative/bad-link) >> >>',
  '<< /Type /Annot /Subtype /Link /Rect [40 700 200 720] /Border [0 0 0] /Dest [3 0 R /XYZ 0 800 0] >>',
  '<< /Type /Annot /Subtype /Link /Rect [40 670 200 690] /Border [0 0 0] /A << /S /GoTo /D [3 0 R /Fit] >> >>',
  '<< /Type /Annot /Subtype /Text /Rect [40 640 60 660] /Contents (note) >>',
  '<< /Length 0 >>\nstream\n\nendstream',
]);

test('링크 주석: 좋은 URI는 links, pdf.js가 해석하지 못한 URI는 invalidLinks, 문서 안 이동은 internalLinks 수로 구분', async () => {
  const { pages } = await readPdf(MIXED);
  assert.equal(pages.length, 1);
  const [p] = pages;
  assert.deepEqual(p.links.map((l) => l.url), ['https://seoyoung-like.github.io/blueseo-resume/projects/alpha/']);
  assert.deepEqual(p.invalidLinks.map((l) => l.unsafeUrl), ['relative/bad-link']);
  assert.equal(p.internalLinks, 2);
});

test('구조 트리·그림 증거: 태그 없는 최소 PDF는 tagged=false, figures=[], paints=[]로 안전하게 읽는다', async () => {
  const { pages } = await readPdf(MIXED);
  assert.equal(pages[0].tagged, false);
  assert.deepEqual(pages[0].figures, []);
  assert.deepEqual(pages[0].paints, []);
});
