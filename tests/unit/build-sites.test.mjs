// scripts/build-sites.sh: 원고 fixture를 준비하는 규칙과, 실패해도 이전 결과를 남기는지 Ruby 없이 확인한다.
// 임시 저장소에서 실제 스크립트를 실행하고 `bundle`만 원고를 그대로 복사하는 가짜로 바꾼다.
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
// Windows에서는 PATH의 bash가 WSL일 수 있어 Git Bash를 명시한다.
const BASH = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const skip = process.platform === 'win32' && !existsSync(BASH) && `Git Bash가 없어 건너뜀: ${BASH}`;
const BUNDLE = `#!/usr/bin/env bash
[ "$1" = exec ] || exit 0
while [ $# -gt 0 ]; do case "$1" in --source) src="$2" ;; --destination) dst="$2" ;; --baseurl) base="$2" ;; esac; shift; done
[ ! -e "$src/BROKEN" ] || exit 1
mkdir -p "$dst" && cp -R "$src/." "$dst/" && echo "$base" > "$dst/baseurl"
`;

let root;
let repo;
const put = (rel, text = '') => { const file = path.join(repo, rel); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
const text = (rel) => readFileSync(path.join(repo, rel), 'utf8');
const list = (rel) => (existsSync(path.join(repo, rel)) ? readdirSync(path.join(repo, rel)).sort() : null);
const run = (...args) => spawnSync(BASH, ['scripts/build-sites.sh', ...args], { cwd: repo, encoding: 'utf8', env: { ...process.env, BASEURL: '', PATH: `${path.join(root, 'bin')}${path.delimiter}${process.env.PATH}` } });
const FIX = 'tests/fixtures/sites';

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'build-sites-'));
  repo = path.join(root, '저장소 사본');
  mkdirSync(path.join(root, 'bin'));
  writeFileSync(path.join(root, 'bin', 'bundle'), BUNDLE, { mode: 0o755 });
  mkdirSync(path.join(repo, 'scripts'), { recursive: true });
  copyFileSync(path.join(REPO, 'scripts', 'build-sites.sh'), path.join(repo, 'scripts', 'build-sites.sh'));
  put('docs/index.html', '공개 홈');
  put('docs/about.md', '공개 소개');
  put('docs/_data/resume.yml', '공개 이력서');
  put('docs/projects/index.html', '목록');
  put('docs/projects/public.md', '공개 프로젝트');
  put('docs/001-plan/spec.md', '기획 문서');
  put(`${FIX}/editor-layout/projects/seed.md`, '고정 프로젝트');
  put(`${FIX}/editor-layout/.fixture-remove`, 'projects/*.md\n');
  put(`${FIX}/seeded/_data/resume.yml`, '고정 원고');
  put(`${FIX}/emptied/.fixture-remove`, 'projects/*.md\n');
  put(`${FIX}/emptied/projects/own.md`, '자체 프로젝트');
  put(`${FIX}/plain/about.md`, '바꾼 소개');
  put('tests/fixtures/seed-projects.txt', '# 주석\r\n\r\nseeded\r\n');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('기본 사이트와 fixture마다 정한 원고로 빌드하고, 쓴 원고를 남긴다', { skip }, () => {
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(text('_site/index.html'), '공개 홈');
  assert.equal(text('_site/baseurl').trim(), '/blueseo-resume');
  assert.equal(list('_site').includes('001-plan'), false, '기획 폴더는 빌드 입력에 넣지 않는다');
  assert.deepEqual(list('_site-seeded/projects'), ['index.html', 'seed.md'], '목록에 있는 fixture: 공개 프로젝트 대신 고정 프로젝트');
  assert.deepEqual(list('_site-emptied/projects'), ['index.html', 'own.md'], '.fixture-remove: 공개 프로젝트를 비우고 자체 파일만');
  assert.deepEqual(list('_site-plain/projects'), ['index.html', 'public.md'], '그 밖의 fixture: 공개 원고 그대로');
  assert.equal(text('_site-plain/about.md'), '바꾼 소개');
  assert.deepEqual(list('_fixture-docs'), ['default', 'editor-layout', 'emptied', 'plain', 'seeded']);
  assert.deepEqual(list('_fixture-docs/default'), ['_data', 'about.md', 'projects']);
  assert.equal(text('_fixture-docs/seeded/_data/resume.yml'), '고정 원고');
  assert.equal(text('docs/projects/public.md'), '공개 프로젝트', '원고는 그대로다');
  assert.deepEqual(readdirSync(repo).filter((name) => name.startsWith('.build-sites.')), [], '임시 폴더를 남기지 않는다');
});

test('--site: 기본 사이트만 새로 빌드하고 fixture 결과는 건드리지 않는다', { skip }, () => {
  put('_site/old.html', '이전 결과');
  put('_site-plain/old.html', '이전 결과');
  const r = run('--site');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(list('_site').includes('old.html'), false);
  assert.deepEqual(list('_site-plain'), ['old.html']);
});

test('하나라도 빌드에 실패하면 이름을 알리고 이전 결과를 모두 남긴다', { skip }, () => {
  put('_site/old.html', '이전 결과');
  put(`${FIX}/plain/BROKEN`);
  const r = run();
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /빌드 실패: plain/);
  assert.deepEqual(list('_site'), ['old.html']);
  assert.equal(list('_site-seeded'), null);
  assert.deepEqual(readdirSync(repo).filter((name) => name.startsWith('.build-sites.')), []);
});

test('잘못된 고정 프로젝트 목록과 인자는 빌드 전에 거부한다', { skip }, () => {
  put('tests/fixtures/seed-projects.txt', 'seeded\ntypo-name\n');
  const seed = run();
  assert.equal(seed.status, 1);
  assert.match(seed.stderr, /typo-name/);
  assert.equal(run('--nope').status, 2);
  assert.equal(list('_site'), null);
});

// 작성자가 공개 샘플을 바꾸거나 지워도 시험이 거짓 실패하지 않게, fixture의 대표 ID는 자체 파일이나 고정 프로젝트로 풀려야 한다.
test('실제 fixture의 대표 프로젝트는 공개 원고(docs/projects)에 기대지 않는다', () => {
  const sites = path.join(REPO, FIX);
  const idsIn = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => YAML.parse(readFileSync(path.join(dir, f), 'utf8').split(/^---\r?$/m)[1]).id) : []);
  const seeded = readFileSync(path.join(REPO, 'tests/fixtures/seed-projects.txt'), 'utf8').split(/\r?\n/).filter((line) => line && !line.startsWith('#'));
  const seedIds = idsIn(path.join(sites, 'editor-layout', 'projects'));
  const missingOnPurpose = ['fx-space-id']; // project-edge: id 끝 공백 때문에 풀리지 않는 것이 시험 내용이다
  const problems = [];
  for (const name of readdirSync(sites)) {
    const resume = path.join(sites, name, '_data', 'resume.yml');
    if (!existsSync(resume)) continue; // 공개 원고 전체를 그대로 시험하는 fixture
    const known = [...idsIn(path.join(sites, name, 'projects')), ...(seeded.includes(name) ? seedIds : []), ...missingOnPurpose];
    for (const id of YAML.parse(readFileSync(resume, 'utf8')).featured_project_ids ?? []) if (!known.includes(id)) problems.push(`${name}: ${id}`);
  }
  assert.deepEqual(problems, []);
});
