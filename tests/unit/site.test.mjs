// scripts/site.mjs의 공개 단계: 임시 폴더에 만든 원격 저장소로만 확인한다(실제 GitHub에는 닿지 않는다).
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { publish, readyCommit } from '../../scripts/site.mjs';

let root;
let repo;
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const remote = (...args) => execFileSync('git', ['--git-dir', path.join(root, 'origin.git'), ...args], { encoding: 'utf8' }).trim();
const save = (message) => git('-c', 'user.name=site test', '-c', 'user.email=site-test@example.invalid', 'commit', '--quiet', '-am', message); // 저장소에는 작성자 설정을 두지 않는다
const put = (rel, text) => { const file = path.join(repo, rel); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'site-publish-'));
  repo = path.join(root, 'repo');
  mkdirSync(repo);
  execFileSync('git', ['init', '--quiet', '--bare', path.join(root, 'origin.git')]);
  git('init', '--quiet', '--initial-branch=main');
  git('config', 'core.autocrlf', 'true');
  git('remote', 'add', 'origin', path.join(root, 'origin.git'));
  put('.gitignore', '/_site/\n*.pdf\n');
  put('docs/index.md', '원고\n');
  git('add', '.');
  save('원고');
  git('push', '--quiet', 'origin', 'main');
  put('_site/index.html', '<p>한글</p>\r\n');
  put('_site/resume.pdf', '%PDF-');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('검사한 _site를 그대로 gh-pages에 올리고, 다시 올리면 그 위에 새 커밋을 쌓는다', () => {
  const commit = readyCommit(repo);
  assert.equal(commit, git('rev-parse', 'HEAD'));
  publish(repo, commit);
  assert.deepEqual(remote('ls-tree', '-r', '--name-only', 'gh-pages').split('\n'), ['.nojekyll', 'index.html', 'resume.pdf'], '무시 규칙과 관계없이 전부, Jekyll 재빌드 없이');
  assert.equal(execFileSync('git', ['--git-dir', path.join(root, 'origin.git'), 'show', 'gh-pages:index.html'], { encoding: 'utf8' }), '<p>한글</p>\r\n', '검사한 바이트 그대로(줄 끝 변환 없음)');
  assert.match(remote('log', '-1', '--format=%s', 'gh-pages'), new RegExp(commit.slice(0, 7)));
  assert.equal(remote('log', '-1', '--format=%an <%ae>, %cn <%ce>', 'gh-pages'), 'site test <site-test@example.invalid>, site test <site-test@example.invalid>', '공개한 커밋의 작성자');
  const first = remote('rev-parse', 'gh-pages');
  publish(repo, commit); // 공개를 껐다가 다시 켤 때는 내용이 같아도 새 커밋이 필요하다
  assert.equal(remote('rev-parse', 'gh-pages^'), first);
  assert.equal(remote('rev-parse', 'main'), commit, 'main은 그대로다');
  assert.equal(git('status', '--porcelain'), '', '작업 폴더와 스테이징도 그대로다');
  assert.equal(git('branch', '--format=%(refname:short)'), 'main');
});

test('저장하지 않은 원고나 main에 없는 커밋은 공개하지 않는다', () => {
  put('메모.txt', '사이트와 관계없는 파일');
  readyCommit(repo);
  put('docs/index.md', '고치는 중\n');
  assert.throws(() => readyCommit(repo), /커밋하지 않은 변경[\s\S]*docs\/index\.md/);
  save('아직 올리지 않음');
  assert.throws(() => readyCommit(repo), /origin\/main/);
  git('push', '--quiet', 'origin', 'main');
  readyCommit(repo);
});
