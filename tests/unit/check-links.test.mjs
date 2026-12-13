// T022: 빌드 결과 링크·기획 누출 검사(FR-003·052·056, US7 AS3, SC-001·006).
// fixture: tests/fixtures/links/<사례>/ = 사이트 루트(`/blueseo-resume/`에 대응). T024의 Jekyll 누출 빌드는 맨 아래 시험.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLinks, formatReport } from '../../scripts/check-links.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const FIX = path.join(REPO, 'tests', 'fixtures', 'links');
const SCRIPT = path.join(REPO, 'scripts', 'check-links.mjs');
const OPTS = { prefix: '/blueseo-resume/', publicBase: 'https://seoyoung-like.github.io/blueseo-resume/' };
const run = (name) => checkLinks({ siteDir: path.join(FIX, name), ...OPTS });
const rows = (r) => r.failures.map(({ page, attribute, target, reason }) => ({ page, attribute, target, reason }));

test('ok: 상대·접두사·공개 절대 URL, 디렉터리, 퍼센트 인코딩, srcset, id/name 조각이 모두 통과하고 외부·다른 저장소는 무시', () => {
  const r = run('ok');
  assert.deepEqual(rows(r), []);
  assert.equal(r.ok, true);
  assert.ok(r.checked >= 14, `검사한 내부 참조 ${r.checked}개`);
});

const CASES = [
  ['broken-link', { page: 'index.html', attribute: 'href', target: 'missing/', reason: 'missing' }],
  ['unprefixed-asset', { page: 'index.html', attribute: 'href', target: '/assets/site.css', reason: 'unprefixed' }],
  ['missing-fragment-same-page', { page: 'index.html', attribute: 'href', target: '#nope', reason: 'missing-fragment' }],
  ['missing-fragment-other-page', { page: 'index.html', attribute: 'href', target: 'about/#nope', reason: 'missing-fragment' }],
  ['public-absolute-missing', { page: 'index.html', attribute: 'href', target: 'https://seoyoung-like.github.io/blueseo-resume/missing/', reason: 'missing' }],
  ['planning-leak-dir', { page: '001-github-pages-resume/', attribute: '-', target: '001-github-pages-resume/', reason: 'planning-leak' }],
];
for (const [name, expected] of CASES) {
  test(`${name}: 원본 페이지·속성·대상·이유(${expected.reason}) 한 건으로 실패`, () => {
    const r = run(name);
    assert.equal(r.ok, false);
    assert.deepEqual(rows(r), [expected]);
  });
}

test('srcset-comma: URL 안의 쉼표(외부 CDN·data:·끝 쉼표)를 후보 경계로 자르지 않고 뒤의 내부 후보만 판정', () => {
  // WHATWG "parsing a srcset attribute": URL은 공백 전까지, 끝 쉼표만 제거, descriptor 뒤의 쉼표가 후보 경계.
  const r = run('srcset-comma');
  assert.deepEqual(rows(r), [
    { page: 'index.html', attribute: 'srcset', target: 'assets/after-cdn.png', reason: 'missing' },
    { page: 'index.html', attribute: 'srcset', target: 'assets/after-data.png', reason: 'missing' },
  ]);
});

test('기획 표식: 다른 경로로 출력된 기획 문서(표식 포함 HTML·원문 파일)를 planning-leak으로 보고', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-links-marker-'));
  try {
    mkdirSync(path.join(dir, 'leak-test'));
    writeFileSync(path.join(dir, 'index.html'), '<!doctype html><a href="leak-test/">x</a>');
    writeFileSync(path.join(dir, 'leak-test', 'index.html'), '<!-- planning-doc-marker: blueseo-resume-planning -->\n<h1>기획</h1>');
    writeFileSync(path.join(dir, 'notes.md'), '<!-- planning-doc-marker: blueseo-resume-planning -->\n');
    const r = checkLinks({ siteDir: dir, ...OPTS });
    assert.deepEqual(rows(r), [
      { page: 'leak-test/index.html', attribute: '-', target: 'planning-doc-marker', reason: 'planning-leak' },
      { page: 'notes.md', attribute: '-', target: 'planning-doc-marker', reason: 'planning-leak' },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('사이트 밖으로 벗어나는 상대 경로는 unprefixed로 실패한다', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-links-escape-'));
  try {
    writeFileSync(path.join(dir, 'index.html'), '<!doctype html><a href="../other/">x</a>');
    assert.deepEqual(rows(checkLinks({ siteDir: dir, ...OPTS })), [
      { page: 'index.html', attribute: 'href', target: '../other/', reason: 'unprefixed' },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('formatReport: | 원본 페이지 | 속성 | 대상 | 이유 | 표', () => {
  const text = formatReport(run('broken-link'));
  assert.match(text, /\| 원본 페이지 \| 속성 \| 대상 \| 이유 \|/);
  assert.match(text, /\| index\.html \| href \| missing\/ \| missing \|/);
  assert.match(formatReport(run('ok')), /실패 0건/);
});

test('CLI: 통과 0, 실패 1, 인자 오류 2, $GITHUB_STEP_SUMMARY에 보고를 덧붙인다', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-links-summary-'));
  try {
    const summary = path.join(dir, 'summary.md');
    const env = { ...process.env, GITHUB_STEP_SUMMARY: summary };
    const ok = spawnSync(process.execPath, [SCRIPT, '--site', path.join(FIX, 'ok')], { encoding: 'utf8', env });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    const bad = spawnSync(process.execPath, [SCRIPT, '--site', path.join(FIX, 'unprefixed-asset'), '--prefix', '/blueseo-resume/'], { encoding: 'utf8', env });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /unprefixed/);
    assert.match(readFileSync(summary, 'utf8'), /\/assets\/site\.css \| unprefixed/);
    assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status, 2);
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--site', path.join(dir, 'nope')], { encoding: 'utf8' }).status, 2);
    const msys = spawnSync(process.execPath, [SCRIPT, '--site', path.join(FIX, 'ok'), '--prefix', 'C:/Program Files/Git/blueseo-resume/'], { encoding: 'utf8' });
    assert.equal(msys.status, 2);
    assert.match(msys.stderr, /MSYS_NO_PATHCONV/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// T024: scripts/build-sites.sh가 만든 임시 Jekyll 소스 사본 빌드(leak-open: exclude 해제, leak-closed: 원래 exclude).
// 두 빌드 모두 같은 기획 문서(front matter permalink /leak-test/, 본문 표식)와 자리표시 resume.pdf를 가진다.
const LEAK_OPEN = path.join(REPO, '_site-leak-open');
const LEAK_CLOSED = path.join(REPO, '_site-leak-closed');
const leakBuilt = existsSync(LEAK_OPEN) && existsSync(LEAK_CLOSED);
test('T024 임시 소스 사본: exclude 해제 빌드는 planning-leak 실패, 복구 빌드는 전체 통과', { skip: !leakBuilt && '누출 시험 빌드 없음(scripts/build-sites.sh를 Docker에서 먼저 실행)' }, () => {
  const open = checkLinks({ siteDir: LEAK_OPEN, ...OPTS });
  assert.equal(open.ok, false);
  assert.deepEqual(rows(open).filter((f) => f.reason !== 'planning-leak'), []);
  assert.ok(rows(open).some((f) => f.page === 'leak-test/index.html' && f.reason === 'planning-leak'), JSON.stringify(rows(open)));
  const closed = checkLinks({ siteDir: LEAK_CLOSED, ...OPTS });
  assert.deepEqual(rows(closed), []);
});
