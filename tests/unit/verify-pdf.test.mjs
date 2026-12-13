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

test('formatReport: 결과 표', () => {
  const r = verify('contact-changed', pdf('home'));
  const text = formatReport(r);
  assert.match(text, /\| 코드 \| 쪽 \| 내용 \|/);
  assert.match(text, /\| missing-link \| - \| https:\/\/github\.com\/example-fixture\/changed \|/);
  assert.match(formatReport(verify('home', pdf('home'))), /실패 0건/);
});

test('CLI: 인자 오류 2, 없는 PDF 파일은 missing-file로 1', () => {
  const run = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: '' } });
  assert.equal(run([]).status, 2);
  assert.equal(run(['--pdf', 'x.pdf', '--html', path.join(FIX, 'home.html'), '--public', PUBLIC, '--url-notation', 'footnote']).status, 2);
  const missing = run(['--pdf', path.join(FIX, 'none.pdf'), '--html', path.join(FIX, 'home.html'), '--public', PUBLIC]);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /missing-file/);
});
