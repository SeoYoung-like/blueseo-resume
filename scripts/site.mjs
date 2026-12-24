#!/usr/bin/env node
// 사이트를 빌드·검사하고, --publish를 주면 공개한다. 저장소에 Actions 워크플로가 없으므로 공개 전 검사는 모두 여기서 한다.
//
//   npm run site            빌드 → 기본 PDF → PDF·링크·원고 검사 → 360px 캡처. 결과는 _site/와 captures/
//   npm run site:publish    같은 검사를 통과한 _site를 gh-pages 브랜치에 올린다. 공개한 내용을 저장소에서 다시 만들 수 있도록
//                           원고를 모두 커밋했고 그 커밋이 origin/main일 때만 한다
//
// 어느 단계든 실패하면 멈추므로 공개 중이던 사이트는 그대로 남는다. 공개 끄기는 저장소 Settings → Pages → Unpublish site.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PUBLIC } from './check-links.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const SOURCES = ['docs', 'scripts', 'Gemfile', 'Gemfile.lock', 'package.json', 'package-lock.json']; // 사이트 내용을 정하는 파일

function run(command, args) {
  const { status, error } = spawnSync(command, args, { cwd: REPO, stdio: 'inherit' });
  if (error) throw new Error(`${command}를 실행할 수 없습니다(${error.message}).`);
  if (status !== 0) throw new Error(`실패: ${command} ${args.join(' ')}`);
}

/** Jekyll은 Docker로 돌린다. Bundler가 있는 Linux·macOS에서는 바로 실행한다. */
function build() {
  const jekyll = ['bash', 'scripts/build-sites.sh', '--site'];
  if (process.platform !== 'win32' && spawnSync('bundle', ['--version']).status === 0) {
    run(jekyll[0], jekyll.slice(1));
  } else {
    if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) throw new Error('Docker가 실행 중이 아닙니다. Docker Desktop을 켠 뒤 다시 실행하세요.');
    run('docker', ['run', '--rm', '-v', `${path.resolve(REPO)}:/srv/site`, '-w', '/srv/site', '-e', 'BUNDLE_PATH=/srv/site/.bundle/vendor', '-e', 'BUNDLE_FROZEN=true', 'ruby:3.3-bookworm', ...jekyll]);
  }
  run(process.execPath, ['scripts/build-pdf.mjs', '--site', '_site', '--out', '_site/resume.pdf']);
  run(process.execPath, ['scripts/verify-pdf.mjs', '--pdf', '_site/resume.pdf', '--html', '_site/index.html']);
  run(process.execPath, ['scripts/check-links.mjs', '--site', '_site']);
  run(process.execPath, ['scripts/check-content.mjs', '--docs', 'docs']);
  run(process.execPath, ['scripts/capture-mobile.mjs', '--site', '_site', '--out', 'captures']);
}

function git(repo, args, env = {}) {
  const { status, stdout, stderr, error } = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, ...env } });
  if (status !== 0) throw new Error(`git ${args[0]} 실패: ${(stderr || error?.message || '').trim()}`);
  return stdout.trim();
}

/** 공개해도 되는 커밋. 사이트 파일에 커밋하지 않은 변경이 있거나 origin/main과 다르면 던진다. */
export function readyCommit(repo) {
  const changed = git(repo, ['status', '--porcelain', '--', ...SOURCES]);
  if (changed) throw new Error(`커밋하지 않은 변경이 있습니다. 커밋해 main에 올린 뒤 공개하세요.\n${changed}`);
  git(repo, ['fetch', '--quiet', 'origin', 'main']);
  const [head, main] = ['HEAD', 'FETCH_HEAD'].map((name) => git(repo, ['rev-parse', name]));
  if (head !== main) throw new Error(`지금 커밋(${head.slice(0, 7)})이 origin/main(${main.slice(0, 7)})과 다릅니다. main을 맞춘 뒤 공개하세요.`);
  return head;
}

/** repo/_site를 gh-pages 브랜치의 새 커밋으로 올린다. 임시 인덱스를 써서 작업 폴더·스테이징·현재 브랜치는 건드리지 않는다. */
export function publish(repo, commit) {
  const site = path.join(repo, '_site');
  writeFileSync(path.join(site, '.nojekyll'), ''); // GitHub가 빌드된 파일을 Jekyll로 다시 빌드하지 않게 한다
  const temp = mkdtempSync(path.join(tmpdir(), 'site-index-'));
  try {
    const env = { GIT_INDEX_FILE: path.join(temp, 'index'), GIT_WORK_TREE: site, GIT_DIR: git(repo, ['rev-parse', '--absolute-git-dir']) };
    git(site, ['-c', 'core.autocrlf=false', 'add', '--all', '--force', '.'], env);
    const tree = git(site, ['write-tree'], env);
    const parent = git(repo, ['ls-remote', 'origin', 'refs/heads/gh-pages']).split('\t')[0];
    if (parent) git(repo, ['fetch', '--quiet', 'origin', 'gh-pages']);
    // 작성자는 공개하는 커밋을 따른다. PC에 git 이름·메일 설정이 없어도 되고, main에 없던 메일 주소가 공개되지 않는다.
    const [name, email] = git(repo, ['log', '-1', '--format=%an%n%ae', commit]).split('\n');
    const author = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email };
    const published = git(repo, ['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', `사이트 공개: main ${commit.slice(0, 7)}`], author);
    git(repo, ['push', '--quiet', 'origin', `${published}:refs/heads/gh-pages`]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function main(argv) {
  if (argv.length > 1 || (argv[0] && argv[0] !== '--publish')) {
    console.error('사용법: npm run site 또는 npm run site:publish');
    process.exit(2);
  }
  const publishing = argv[0] === '--publish';
  const commit = publishing && readyCommit(REPO);
  build();
  if (!publishing) return console.log('\n빌드와 검사를 마쳤습니다. _site/와 captures/를 확인하세요. 공개하지는 않았습니다.');
  if (readyCommit(REPO) !== commit) throw new Error('빌드하는 동안 커밋이 바뀌었습니다. 다시 실행하세요.');
  publish(REPO, commit);
  console.log(`\ngh-pages에 올렸습니다(main ${commit.slice(0, 7)}). 저장소의 Pages Source가 gh-pages이면 몇 분 안에 ${DEFAULT_PUBLIC} 에 반영됩니다.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(`\nsite: ${err.message}`);
    process.exit(1);
  }
}
