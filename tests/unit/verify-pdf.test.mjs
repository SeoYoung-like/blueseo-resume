// T027: 기본 PDF 검증(FR-022 a~d, SC-003). fixture: tests/fixtures/pdf/<이름>.html + <이름>[.append].pdf.json(손으로 쓴 PDF 추출 모델).
// 실제 Chromium PDF에 대한 검증은 E2E(T029, tests/e2e/pdf-default.spec.mjs)에서 한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectedFromHtml, comparePdf, formatReport } from '../../scripts/verify-pdf.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const FIX = path.join(REPO, 'tests', 'fixtures', 'pdf');
const SCRIPT = path.join(REPO, 'scripts', 'verify-pdf.mjs');
const PUBLIC = 'https://seoyoung-like.github.io/blueseo-resume/';
const html = (name) => readFileSync(path.join(FIX, `${name}.html`), 'utf8');
const model = (name) => JSON.parse(readFileSync(path.join(FIX, `${name}.pdf.json`), 'utf8'));
const links = (pages) => pages.map((p) => ({ ...p, links: p.links.map((url) => ({ url, rect: [0, 0, 1, 1] })) }));
const pdf = (name, edit = (m) => m) => ({ pages: links(edit(structuredClone(model(name))).pages) });
const verify = (htmlName, pdfModel, urlNotation = 'none') =>
  comparePdf(expectedFromHtml(html(htmlName), { publicBase: PUBLIC, urlNotation }), pdfModel, { publicBase: PUBLIC });
const codes = (r) => [...new Set(r.failures.map((f) => f.code))].sort();

test('정상: 인쇄 대상 범위 밖(메뉴·다운로드 링크·PDF 버튼)이 HTML에 있어도 본문·링크·크기가 맞으면 통과', () => {
  const expected = expectedFromHtml(html('home'), { publicBase: PUBLIC });
  assert.deepEqual(expected.links.sort(), [
    'https://github.com/example-fixture',
    'https://seoyoung-like.github.io/blueseo-resume/projects/alpha/',
    'mailto:fixture@example.com',
  ]);
  assert.ok(!expected.text.includes('기본PDF다운로드') && !expected.text.includes('홈(이력서)'));
  const r = verify('home', pdf('home'));
  assert.deepEqual(r.failures, []);
  assert.equal(r.ok, true);
});

test('(c) 본문 한 문단 누락 → text-mismatch(어긋난 위치 보고)', () => {
  const r = verify('home', pdf('home', (m) => { m.pages[1].text = m.pages[1].text.replace('둘째 문단: 운영 화면을 다듬었습니다.\n', ''); return m; }));
  assert.deepEqual(codes(r), ['text-mismatch']);
  assert.match(r.failures[0].detail, /둘째문단/);
});

test('(b) 한글 누락(추출 불가) → no-hangul', () => {
  const r = verify('home', pdf('home', (m) => { for (const p of m.pages) p.text = p.text.replace(/[가-힣]/g, ''); return m; }));
  assert.deepEqual(codes(r), ['no-hangul', 'text-mismatch']);
});

test('(d) 링크 주석 0개 → no-links와 누락 링크', () => {
  const r = verify('home', pdf('home', (m) => { for (const p of m.pages) p.links = []; return m; }));
  assert.deepEqual(codes(r), ['missing-link', 'no-links']);
  assert.equal(r.failures.filter((f) => f.code === 'missing-link').length, 3);
});

test('(d) localhost·127.0.0.1 링크 → local-link', () => {
  for (const local of ['http://127.0.0.1:4173/blueseo-resume/projects/alpha/', 'http://localhost:4173/blueseo-resume/projects/alpha/']) {
    const r = verify('home', pdf('home', (m) => { m.pages[1].links = [local]; return m; }));
    assert.deepEqual(codes(r), ['extra-link', 'local-link', 'missing-link'], local);
    assert.equal(r.failures.find((f) => f.code === 'local-link').detail, local);
  }
});

test('(d) 정상 링크가 모두 있어도 해석 불가 URI 주석(pdf.js unsafeUrl)이 섞이면 invalid-link, 문서 안 이동 주석은 영향 없음', () => {
  const r = verify('home', pdf('home', (m) => { m.pages[1].invalidLinks = [{ unsafeUrl: 'relative/bad-link', rect: [0, 0, 1, 1] }]; m.pages[1].internalLinks = 3; return m; }));
  assert.deepEqual(r.failures, [{ code: 'invalid-link', page: 2, detail: 'relative/bad-link' }]);
  const internalOnly = verify('home', pdf('home', (m) => { m.pages[0].internalLinks = 2; return m; }));
  assert.deepEqual(internalOnly.failures, []);
});

test('(d) 잘못된 접두사(/resume/) → bad-prefix', () => {
  const r = verify('home', pdf('home', (m) => { m.pages[1].links = ['https://seoyoung-like.github.io/resume/projects/alpha/']; return m; }));
  assert.deepEqual(codes(r), ['bad-prefix', 'extra-link', 'missing-link']);
});

test('(d) 연락처 링크 변경이 PDF에 반영되지 않음 → missing-link·extra-link', () => {
  const r = verify('contact-changed', pdf('home'));
  assert.deepEqual(codes(r), ['extra-link', 'missing-link']);
  assert.deepEqual(r.failures.map((f) => `${f.code} ${f.detail}`).sort(), [
    'extra-link https://github.com/example-fixture',
    'missing-link https://github.com/example-fixture/changed',
  ]);
});

test('(a) Letter 크기 페이지 포함 → page-size(쪽 번호와 크기)', () => {
  const r = verify('home', pdf('home', (m) => { Object.assign(m.pages[1], { width: 612, height: 792 }); return m; }));
  assert.deepEqual(codes(r), ['page-size']);
  assert.equal(r.failures[0].page, 2);
  assert.match(r.failures[0].detail, /612×792/);
});

test('(a) 페이지 없음 → no-pages', () => {
  assert.deepEqual(codes(verify('home', { pages: [] })), ['missing-link', 'no-hangul', 'no-links', 'no-pages', 'text-mismatch']);
});

test('--url-notation append: 링크 텍스트 뒤 " (<url>)" 병기가 있으면 통과, none 기대로는 불일치', () => {
  assert.deepEqual(verify('home', pdf('home.append'), 'append').failures, []);
  assert.deepEqual(codes(verify('home', pdf('home.append'), 'none')), ['text-mismatch']);
});

test('--url-notation append: 병기 누락 → text-mismatch', () => {
  assert.deepEqual(codes(verify('home', pdf('home'), 'append')), ['text-mismatch']);
});

test('append: 본문에 같은 URL 문자열이 원래 있어도 DOM 위치로 기대 텍스트를 만든다', () => {
  assert.deepEqual(verify('url-in-body', pdf('url-in-body.append'), 'append').failures, []);
  // 링크 뒤 병기만 빠지고 본문 URL은 남은 PDF: 문자열 제거 방식이면 통과로 오판할 사례
  const missing = pdf('url-in-body.append', (m) => { m.pages[0].text = m.pages[0].text.replace('GitHub (https://github.com/example-fixture)', 'GitHub'); return m; });
  assert.deepEqual(codes(verify('url-in-body', missing, 'append')), ['text-mismatch']);
});

// T027 사진 누락 검증: 원 HTML의 인쇄 대상 프로필 사진(figure.profile-photo > img)이 PDF에 렌더링됐는지 확인한다.
// 태그 PDF는 Figure alt와 그 표식(MCID) 안의 실제 paint(raster·vector)로, untagged PDF는 상단 프로필 자리의 raster paint로 확인한다.
const FRAME_BOX = { left: 40.1, right: 139.8, bottom: 698.3, top: 798.0 };
const PHOTO_BOX = { left: 40.5, right: 139.5, bottom: 698.7, top: 797.7 };
const photoModel = (overrides = {}) => {
  const model = pdf('home');
  model.pages[0] = { ...model.pages[0], tagged: false, figures: [], paints: [], ...overrides };
  return model;
};
const verifyPhoto = (htmlName, model, htmlText = null) => {
  const source = htmlText ?? html(htmlName);
  return comparePdf(expectedFromHtml(source, { publicBase: PUBLIC }), model, { publicBase: PUBLIC });
};
const PHOTO_TAG = { alt: null, mcids: [6] };
const FRAME_PAINT = { kind: 'vector', mcids: [6], bbox: FRAME_BOX };

test('사진 기대값: 인쇄 대상 figure.profile-photo > img의 alt·src를 읽고, 사진이 없으면 null', () => {
  const withPhoto = expectedFromHtml(html('photo'), { publicBase: PUBLIC });
  assert.deepEqual(withPhoto.photo, { alt: '가상의 무늬 사진', src: '/blueseo-resume/assets/fixtures/profile-photo.png' });
  assert.equal(expectedFromHtml(html('home'), { publicBase: PUBLIC }).photo, null);
  const screenOnly = html('photo').replace('<figure class="profile-photo">', '<div data-screen-only><figure class="profile-photo">').replace('</figure>', '</figure></div>');
  assert.equal(expectedFromHtml(screenOnly, { publicBase: PUBLIC }).photo, null, '인쇄 대상 밖 이미지는 기대하지 않는다');
});

test('태그 PDF raster 사진: Figure alt 표식 안에 paint가 있으면 통과, 없으면 photo-missing', () => {
  const present = photoModel({
    tagged: true,
    figures: [PHOTO_TAG, { alt: '가상의 무늬 사진', mcids: [7] }],
    paints: [FRAME_PAINT, { kind: 'raster', mcids: [7], bbox: PHOTO_BOX }],
  });
  assert.deepEqual(verifyPhoto('photo', present).failures, []);
  const omitted = photoModel({ tagged: true, figures: [PHOTO_TAG], paints: [FRAME_PAINT] });
  assert.deepEqual(codes(verifyPhoto('photo', omitted)), ['photo-missing']);
  const markerOnly = photoModel({
    tagged: true,
    figures: [PHOTO_TAG, { alt: '가상의 무늬 사진', mcids: [7] }],
    paints: [FRAME_PAINT],
  });
  assert.deepEqual(codes(verifyPhoto('photo', markerOnly)), ['photo-missing'], '표식만 있고 렌더링된 그림이 없으면 실패');
});

test('태그 PDF vector(SVG) 사진: 표식 안 vector paint로 통과/누락 검출', () => {
  const present = photoModel({
    tagged: true,
    figures: [PHOTO_TAG, { alt: '가상의 무늬 사진', mcids: [7] }],
    paints: [FRAME_PAINT, { kind: 'vector', mcids: [7], bbox: PHOTO_BOX }],
  });
  assert.deepEqual(verifyPhoto('photo', present).failures, []);
  const omitted = photoModel({ tagged: true, figures: [PHOTO_TAG], paints: [FRAME_PAINT] });
  assert.deepEqual(codes(verifyPhoto('photo', omitted)), ['photo-missing']);
});

test('빈 alt 사진: 태그 PDF 레거시 raster는 통과, Figure 없는 vector·누락·다른 alt는 실패', () => {
  const emptyHtml = html('photo').replace('alt="가상의 무늬 사진"', 'alt=""');
  const base = { tagged: true, figures: [PHOTO_TAG], paints: [FRAME_PAINT] };
  const raster = photoModel({ ...base, paints: [FRAME_PAINT, { kind: 'raster', mcids: [], bbox: PHOTO_BOX }] });
  assert.deepEqual(verifyPhoto('photo', raster, emptyHtml).failures, []);
  // 사용자 직접 승인(strict_current_output, BATCH-032): Figure 없는 옛 tagged 비표식 vector는 사진 증거 부족으로 실패 처리한다.
  const vector = photoModel({ ...base, paints: [FRAME_PAINT, { kind: 'vector', mcids: [], bbox: PHOTO_BOX }] });
  assert.deepEqual(codes(verifyPhoto('photo', vector, emptyHtml)), ['photo-missing']);
  const omitted = photoModel(base);
  assert.deepEqual(codes(verifyPhoto('photo', omitted, emptyHtml)), ['photo-missing']);
  const wrongAlt = photoModel({
    tagged: true,
    figures: [PHOTO_TAG, { alt: '다른 사진', mcids: [7] }],
    paints: [FRAME_PAINT, { kind: 'raster', mcids: [7], bbox: PHOTO_BOX }],
  });
  assert.deepEqual(codes(verifyPhoto('photo', wrongAlt, emptyHtml)), ['photo-mismatch']);
});

test('Q-PHOTO-01: 태그 PDF 같은 alt 사진이 프로필 자리 밖(옮겨진 위치)에만 그려지면 photo-missing', () => {
  const relocated = { left: 339.75, right: 440.25, bottom: 581.67, top: 682.17 };
  for (const kind of ['raster', 'vector']) {
    const moved = photoModel({
      tagged: true,
      figures: [PHOTO_TAG, { alt: '가상의 무늬 사진', mcids: [7] }],
      paints: [FRAME_PAINT, { kind, mcids: [7], bbox: relocated }],
    });
    assert.deepEqual(codes(verifyPhoto('photo', moved)), ['photo-missing'], kind);
  }
});

test('Q-PHOTO-02: 빈 alt 태그 PDF에서 사진 틀 안의 작은 CSS 장식(vector)만 있으면 photo-missing', () => {
  const emptyHtml = html('photo').replace('alt="가상의 무늬 사진"', 'alt=""');
  const decoration = photoModel({
    tagged: true,
    figures: [PHOTO_TAG],
    paints: [FRAME_PAINT, { kind: 'vector', mcids: [], bbox: { left: 46.5, right: 91.5, bottom: 746.67, top: 791.67 } }],
  });
  assert.deepEqual(codes(verifyPhoto('photo', decoration, emptyHtml)), ['photo-missing']);
});

test('PHOTOSTRICT-01: 빈 alt 태그 PDF에서 사진과 같은 크기의 비표식 CSS vector 장식은 photo-missing', () => {
  const emptyHtml = html('photo').replace('alt="가상의 무늬 사진"', 'alt=""');
  const decoration = photoModel({
    tagged: true,
    figures: [PHOTO_TAG],
    paints: [FRAME_PAINT, { kind: 'vector', mcids: [], bbox: { left: 45, right: 135, bottom: 703.17, top: 793.17 } }],
  });
  assert.deepEqual(codes(verifyPhoto('photo', decoration, emptyHtml)), ['photo-missing']);
});

test('PHOTOSTRICT-02: 틀 없이 옮긴 같은 alt raster는 실제 프로필 위치 기준으로 실패, 틀 안 작은 SVG paint는 통과', () => {
  const shifted = photoModel({
    tagged: true,
    figures: [{ alt: '가상의 무늬 사진', mcids: [7] }],
    paints: [{ kind: 'raster', mcids: [7], bbox: { left: 182.25, right: 282.75, bottom: 626.67, top: 727.17 } }],
  });
  assert.deepEqual(codes(verifyPhoto('photo', shifted)), ['photo-missing']);
  const normalNoFrame = photoModel({
    tagged: true,
    figures: [{ alt: '가상의 무늬 사진', mcids: [7] }],
    paints: [{ kind: 'raster', mcids: [7], bbox: PHOTO_BOX }],
  });
  assert.deepEqual(verifyPhoto('photo', normalNoFrame).failures, []);
  const smallSvgInFrame = photoModel({
    tagged: true,
    figures: [PHOTO_TAG, { alt: '가상의 무늬 사진', mcids: [7] }],
    paints: [FRAME_PAINT, { kind: 'vector', mcids: [7], bbox: { left: 60, right: 110, bottom: 720, top: 770 } }],
  });
  assert.deepEqual(verifyPhoto('photo', smallSvgInFrame).failures, []);
});

test('빈 alt 태그 PDF: buildPdf 기본 alt Figure가 프로필 위치에 그려지면 통과, 표식만 있거나 위치 밖이면 photo-missing', () => {
  const emptyHtml = html('photo').replace('alt="가상의 무늬 사진"', 'alt=""');
  const PDF_PHOTO_ALT = '프로필 사진(설명 없음)';
  for (const kind of ['raster', 'vector']) {
    const present = photoModel({
      tagged: true,
      figures: [PHOTO_TAG, { alt: PDF_PHOTO_ALT, mcids: [7] }],
      paints: [FRAME_PAINT, { kind, mcids: [7], bbox: PHOTO_BOX }],
    });
    assert.deepEqual(verifyPhoto('photo', present, emptyHtml).failures, [], kind);
  }
  const markerOnly = photoModel({ tagged: true, figures: [PHOTO_TAG, { alt: PDF_PHOTO_ALT, mcids: [7] }], paints: [FRAME_PAINT] });
  assert.deepEqual(codes(verifyPhoto('photo', markerOnly, emptyHtml)), ['photo-missing']);
  const relocated = photoModel({
    tagged: true,
    figures: [PHOTO_TAG, { alt: PDF_PHOTO_ALT, mcids: [7] }],
    paints: [FRAME_PAINT, { kind: 'raster', mcids: [7], bbox: { left: 339.75, right: 440.25, bottom: 581.67, top: 682.17 } }],
  });
  assert.deepEqual(codes(verifyPhoto('photo', relocated, emptyHtml)), ['photo-missing']);
});

test('다른 이미지·사진 없음: 잘못된 alt는 photo-mismatch, 사진 없는 HTML은 PDF 이미지와 무관하게 통과', () => {
  const wrongAlt = photoModel({
    tagged: true,
    figures: [PHOTO_TAG, { alt: '다른 사진', mcids: [7] }],
    paints: [FRAME_PAINT, { kind: 'raster', mcids: [7], bbox: PHOTO_BOX }],
  });
  assert.deepEqual(codes(verifyPhoto('photo', wrongAlt)), ['photo-mismatch']);
  const noPhotoWithImage = photoModel({ tagged: false, paints: [{ kind: 'raster', mcids: [], bbox: PHOTO_BOX }] });
  assert.deepEqual(verifyPhoto('home', noPhotoWithImage).failures, []);
});

test('untagged PDF: 상단 프로필 자리 raster paint는 통과, 누락·다른 위치 이미지·vector는 photo-missing', () => {
  const present = photoModel({ paints: [{ kind: 'raster', mcids: [], bbox: PHOTO_BOX }] });
  assert.deepEqual(verifyPhoto('photo', present).failures, []);
  const omitted = photoModel({ paints: [] });
  assert.deepEqual(codes(verifyPhoto('photo', omitted)), ['photo-missing']);
  const otherImage = photoModel({ paints: [{ kind: 'raster', mcids: [], bbox: { left: 100, right: 200, bottom: 100, top: 200 } }] });
  assert.deepEqual(codes(verifyPhoto('photo', otherImage)), ['photo-missing'], '프로필 자리 밖 다른 이미지로 오판하지 않는다');
  const vector = photoModel({ paints: [{ kind: 'vector', mcids: [], bbox: PHOTO_BOX }] });
  assert.deepEqual(codes(verifyPhoto('photo', vector)), ['photo-missing'], 'untagged vector는 확인할 수 없어 통과시키지 않는다');
});

test('기존 모델 호환: 사진 증거 필드가 없는 모델은 crash 없이 photo-missing으로 실패한다', () => {
  const r = verify('photo', pdf('home'));
  assert.deepEqual(codes(r), ['photo-missing']);
});

test('formatReport: 결과 표', () => {
  const r = verify('contact-changed', pdf('home'));
  const text = formatReport(r);
  assert.match(text, /\| 코드 \| 쪽 \| 내용 \|/);
  assert.match(text, /\| missing-link \| - \| https:\/\/github\.com\/example-fixture\/changed \|/);
  assert.match(formatReport(verify('home', pdf('home'))), /실패 0건/);
});

test('CLI: 인자 오류 2, 없는 PDF 파일은 missing-file로 1', () => {
  const run = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  assert.equal(run([]).status, 2);
  assert.equal(run(['--pdf', 'x.pdf', '--html', path.join(FIX, 'home.html'), '--public', PUBLIC, '--url-notation', 'footnote']).status, 2);
  const missing = run(['--pdf', path.join(FIX, 'none.pdf'), '--html', path.join(FIX, 'home.html'), '--public', PUBLIC]);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /missing-file/);
});
