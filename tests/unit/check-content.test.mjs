// T020: 원고 검사(FR-053·054, US7 AS4·5, SC-006). fixture: tests/fixtures/content/<사례>/ = docs/ 형태의 원고 폴더.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, cpSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseHtml } from 'node-html-parser';
import YAML from 'yaml';
import { checkContent, formatReport } from '../../scripts/check-content.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const FIX = path.join(REPO, 'tests', 'fixtures', 'content');
const SCRIPT = path.join(REPO, 'scripts', 'check-content.mjs');
const fixture = (name) => path.join(FIX, name);
const codes = (r) => r.errors.map((e) => e.code);

function withCopy(name, edit, fn) {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-content-'));
  try {
    cpSync(fixture(name), dir, { recursive: true });
    edit(dir);
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('ok: 오류 없음, (더미) 위치를 원고 파일만 YAML 경로·Markdown 줄 번호로 보고', () => {
  const r = checkContent({ docsDir: fixture('ok') });
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
  const rows = r.dummies.map((d) => [d.file, d.location, d.text]);
  assert.deepEqual(rows, [
    ['_data/resume.yml', 'profile.name', '(더미) 홍길동'],
    ['_data/resume.yml', 'profile.contact.email', '(더미) developer@example.invalid'],
    ['_data/resume.yml', 'experience[0].period', '(더미) 2024.03–2024.12'],
    ['about.md', '7행', '(더미) 예시 문단'],
    ['projects/alpha.md', '3행', 'title: "(더미) 알파 프로젝트"'],
    ['projects/beta.md', '10행', '본문 안의 (더미) 문구'],
  ]);
  // YAML 항목에도 원본 줄 번호를 둔다
  assert.deepEqual(r.dummies.slice(0, 3).map((d) => d.line), [3, 6, 11]);
});

test('missing-id: 없는 대표 ID를 YAML 경로·줄과 ID로 실패 보고', () => {
  const r = checkContent({ docsDir: fixture('missing-id') });
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map(({ code, file, location, line, id }) => ({ code, file, location, line, id })), [
    { code: 'missing-featured-id', file: '_data/resume.yml', location: 'featured_project_ids[1]', line: 14, id: 'ghost' },
  ]);
  assert.match(r.errors[0].message, /ghost/);
});

test('duplicate-id: 중복 대표 ID와 중복 프로젝트 id를 각각 위치와 함께 실패 보고', () => {
  const r = checkContent({ docsDir: fixture('duplicate-id') });
  assert.equal(r.ok, false);
  const byCode = Object.fromEntries(r.errors.map((e) => [e.code, e]));
  assert.deepEqual(codes(r).sort(), ['duplicate-featured-id', 'duplicate-project-id']);
  assert.deepEqual(
    (({ file, location, line, id }) => ({ file, location, line, id }))(byCode['duplicate-featured-id']),
    { file: '_data/resume.yml', location: 'featured_project_ids[2]', line: 15, id: 'alpha' },
  );
  const dup = byCode['duplicate-project-id'];
  assert.deepEqual({ file: dup.file, location: dup.location, id: dup.id }, { file: 'projects/beta.md', location: '2행', id: 'beta' });
  assert.match(dup.message, /projects\/beta-copy\.md/);
});

test('planning-copy: 기획 폴더(NNN-*) 안의 (더미)·원고 사본은 보고하지 않는다', () => {
  const r = checkContent({ docsDir: fixture('planning-copy') });
  const ok = checkContent({ docsDir: fixture('ok') });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.dummies, ok.dummies);
  assert.equal(r.dummies.some((d) => d.file.startsWith('001-')), false);
});

test('프로젝트 id 없음(0개)·빈 대표 목록: id 없는 원고는 실패, 빈 featured_project_ids는 통과', () => {
  withCopy('ok', (dir) => {
    const p = path.join(dir, 'projects', 'beta.md');
    writeFileSync(p, readFileSync(p, 'utf8').replace(/^id: beta\r?\n/m, ''));
  }, (dir) => {
    const r = checkContent({ docsDir: dir });
    assert.deepEqual(codes(r).sort(), ['missing-featured-id', 'missing-project-id']);
    const e = r.errors.find((x) => x.code === 'missing-project-id');
    assert.deepEqual([e.file, e.location], ['projects/beta.md', '1행']);
  });
  withCopy('ok', (dir) => {
    const y = path.join(dir, '_data', 'resume.yml');
    writeFileSync(y, readFileSync(y, 'utf8').replace(/featured_project_ids:\r?\n(  - [^\r\n]*\r?\n)+/, 'featured_project_ids: []\n'));
  }, (dir) => assert.deepEqual(checkContent({ docsDir: dir }).errors, []));
});

test('공백 있는 프로젝트 id: 원고 위치와 함께 거부하고 대표 ID는 원문으로 대조(앞뒤 공백을 지우지 않음)', () => {
  for (const raw of ['"alpha "', '" alpha"', '"al pha"', '"alpha\\t"']) {
    withCopy('ok', (dir) => {
      const p = path.join(dir, 'projects', 'alpha.md');
      writeFileSync(p, readFileSync(p, 'utf8').replace(/^id: alpha\r?\n/m, `id: ${raw}\n`));
    }, (dir) => {
      const r = checkContent({ docsDir: dir });
      assert.deepEqual(codes(r).sort(), ['invalid-project-id', 'missing-featured-id'], raw);
      const e = r.errors.find((x) => x.code === 'invalid-project-id');
      assert.deepEqual([e.file, e.location, e.line], ['projects/alpha.md', '2행', 2], raw);
      assert.match(e.message, /공백/);
      assert.equal(r.errors.find((x) => x.code === 'missing-featured-id').id, 'alpha');
    });
  }
});

// 실제 Jekyll `where: 'id', fid`(원문 비교)와 같은 판정인지: 빌드된 각 사이트의 카드 = 검사기가 통과시킨 대표 ID.
const SITE_FIX = path.join(REPO, 'tests', 'fixtures', 'sites');
const builtSites = ['default', ...readdirSync(SITE_FIX)].filter((n) => existsSync(path.join(REPO, n === 'default' ? '_site' : `_site-${n}`, 'projects', 'index.html')));
test('Jekyll where 동일성: 빌드된 사이트마다 목록 카드 = 검사기가 missing으로 보고하지 않은 대표 ID', { skip: !builtSites.includes('project-edge') && '빌드 없음(_site-project-edge): scripts/build-sites.sh 먼저' }, () => {
  for (const name of builtSites) {
    const dir = mkdtempSync(path.join(tmpdir(), 'check-content-where-'));
    try {
      // fixture는 build-sites.sh가 그 빌드에 실제로 쓴 원고 사본(_fixture-docs/<이름>, .fixture-remove 반영)을 우선 쓴다.
      const built = path.join(REPO, '_fixture-docs', name);
      if (name !== 'default' && existsSync(path.join(built, '_data', 'resume.yml'))) cpSync(built, dir, { recursive: true });
      else {
        cpSync(path.join(REPO, 'docs'), dir, { recursive: true, filter: (src) => !/^(\d{3}-|\.jekyll-cache)/.test(path.relative(path.join(REPO, 'docs'), src)) });
        if (name !== 'default') cpSync(path.join(SITE_FIX, name), dir, { recursive: true });
      }
      const r = checkContent({ docsDir: dir });
      const missing = new Set(r.errors.filter((e) => e.code === 'missing-featured-id').map((e) => e.id));
      const featured = YAML.parse(readFileSync(path.join(dir, '_data', 'resume.yml'), 'utf8')).featured_project_ids ?? [];
      const permalinks = new Map();
      const projectDir = path.join(dir, 'projects');
      for (const f of existsSync(projectDir) ? readdirSync(projectDir).filter((x) => x.endsWith('.md')) : []) {
        const fm = YAML.parse(readFileSync(path.join(dir, 'projects', f), 'utf8').replace(/\r\n/g, '\n').split('\n---\n')[0].replace(/^---\n/, ''));
        permalinks.set(fm.id, fm.permalink);
      }
      const expected = featured.filter((id) => !missing.has(id)).map((id) => `/blueseo-resume${permalinks.get(id)}`);
      const html = readFileSync(path.join(REPO, name === 'default' ? '_site' : `_site-${name}`, 'projects', 'index.html'), 'utf8');
      const cards = parseHtml(html).querySelectorAll('article.project-card > a.inline-link').map((a) => a.getAttribute('href'));
      assert.deepEqual(cards, expected, name);
      if (name === 'project-edge') assert.deepEqual([...missing], ['fx-space-id'], name);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('파싱 오류: YAML·front matter 문법 오류를 파일과 줄로 실패 보고', () => {
  withCopy('ok', (dir) => {
    writeFileSync(path.join(dir, '_data', 'resume.yml'), 'profile:\n  name: "열린 따옴표\nfeatured_project_ids: [alpha\n');
    const p = path.join(dir, 'projects', 'alpha.md');
    writeFileSync(p, readFileSync(p, 'utf8').replace('sample: true', 'sample: [true'));
  }, (dir) => {
    const r = checkContent({ docsDir: dir });
    const parse = r.errors.filter((e) => e.code === 'parse-error');
    assert.deepEqual(parse.map((e) => e.file).sort(), ['_data/resume.yml', 'projects/alpha.md']);
    for (const e of parse) assert.match(e.location, /^\d+행$/);
  });
});

test('formatReport: 실패 표와 (더미) 표를 Markdown으로 만든다(| 이스케이프)', () => {
  const text = formatReport(checkContent({ docsDir: fixture('missing-id') }), { root: 'docs' });
  assert.match(text, /\| 파일 \| 위치 \| 내용 \|/);
  assert.match(text, /\| docs\/_data\/resume\.yml \| featured_project_ids\[1\] \(14행\) \| .*ghost.* \|/);
  assert.match(text, /\| 파일 \| 위치\(줄 또는 YAML 경로\) \| 문구 \|/);
  assert.match(text, /\| docs\/about\.md \| 7행 \| \(더미\) 예시 문단 \|/);
  const piped = formatReport({ ok: true, errors: [], dummies: [{ file: 'about.md', location: '1행', text: 'a | b' }] }, { root: 'docs' });
  assert.match(piped, /a \\\| b/);
});

test('CLI: 통과 0, 실패 1, 인자 오류 2, $GITHUB_STEP_SUMMARY에 같은 보고를 덧붙인다', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-content-summary-'));
  try {
    const summary = path.join(dir, 'summary.md');
    const env = { ...process.env, GITHUB_STEP_SUMMARY: summary };
    const ok = spawnSync(process.execPath, [SCRIPT, '--docs', fixture('ok')], { encoding: 'utf8', env });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /\(더미\) 6건/);
    const bad = spawnSync(process.execPath, [SCRIPT, '--docs', fixture('missing-id')], { encoding: 'utf8', env });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /실패 1건/);
    const written = readFileSync(summary, 'utf8');
    assert.match(written, /\(더미\) 6건/);
    assert.match(written, /ghost/);
    const none = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
    assert.equal(none.status, 2);
    const missingDir = spawnSync(process.execPath, [SCRIPT, '--docs', path.join(dir, 'nope')], { encoding: 'utf8' });
    assert.equal(missingDir.status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
