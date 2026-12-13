// T007: scripts/serve-site.mjs의 HTTP 동작 검사(FR-001·003).
// 실제 loopback HTTP 요청으로 접두사 서빙, 디렉터리 index.html, 접두사 없는 요청 404,
// 경로 이탈 거부(403/404), MIME, CLI 기본 주소를 확인한다.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createSiteServer } from '../../scripts/serve-site.mjs';

const SCRIPT = fileURLToPath(new URL('../../scripts/serve-site.mjs', import.meta.url));
const PREFIX = '/blueseo-resume/';
const SECRET = 'OUTSIDE-SECRET-DO-NOT-SERVE';

// 바이너리 비교용 고정 바이트(0x00 포함)
const WOFF2 = Buffer.from([0x77, 0x4f, 0x46, 0x32, 0x00, 0x01, 0x00, 0x00, 0xff, 0x10]);
const PDF = Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', 'latin1');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

let fixture;
let siteRoot;
let server;
let base;
let junctionMade = false;
let fileLinkMade = false;

before(async () => {
  fixture = await mkdtemp(path.join(tmpdir(), 'serve-site-test-'));
  siteRoot = path.join(fixture, 'site');
  const outside = path.join(fixture, 'outside');
  await mkdir(path.join(siteRoot, 'projects', 'sample-a'), { recursive: true });
  await mkdir(path.join(siteRoot, 'assets', 'fonts'), { recursive: true });
  await mkdir(outside, { recursive: true });
  await writeFile(path.join(siteRoot, 'index.html'), '<h1>HOME-INDEX</h1>');
  await writeFile(path.join(siteRoot, 'projects', 'index.html'), '<h1>PROJECTS-INDEX</h1>');
  await writeFile(path.join(siteRoot, 'projects', 'sample-a', 'index.html'), '<h1>DETAIL-A</h1>');
  await writeFile(path.join(siteRoot, 'assets', 'site.css'), 'body{color:#111}');
  await writeFile(path.join(siteRoot, 'assets', 'print-layout.js'), 'export const x = 1;');
  await writeFile(path.join(siteRoot, 'assets', 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  await writeFile(path.join(siteRoot, 'assets', 'thumb.png'), PNG);
  await writeFile(path.join(siteRoot, 'assets', 'fonts', 'PretendardVariable.woff2'), WOFF2);
  await writeFile(path.join(siteRoot, 'resume.pdf'), PDF);
  await writeFile(path.join(outside, 'secret.txt'), SECRET);
  await writeFile(path.join(outside, 'index.html'), `<h1>${SECRET}</h1>`);
  // site 안에서 site 밖을 가리키는 디렉터리 링크(Windows는 junction, 그 외는 symlink)
  try {
    await symlink(outside, path.join(siteRoot, 'escape'), 'junction');
    junctionMade = true;
  } catch {
    junctionMade = false;
  }
  // 루트 안 디렉터리의 index.html 자체가 루트 밖 파일을 가리키는 파일 링크
  await mkdir(path.join(siteRoot, 'linked-page'), { recursive: true });
  try {
    await symlink(path.join(outside, 'index.html'), path.join(siteRoot, 'linked-page', 'index.html'), 'file');
    fileLinkMade = true;
  } catch {
    fileLinkMade = false;
  }

  server = createSiteServer({ root: siteRoot, prefix: PREFIX });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (fixture) await rm(fixture, { recursive: true, force: true });
});

// fetch는 URL의 점 구간을 정규화하므로 원문 경로 그대로 보내는 요청 함수를 쓴다.
function rawRequest(rawPath, { method = 'GET', port = Number(new URL(base).port) } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: rawPath, method }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('접두사 루트 요청은 index.html을 text/html로 반환한다', async () => {
  const res = await rawRequest('/blueseo-resume/');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /^text\/html\b/);
  assert.equal(res.body.toString(), '<h1>HOME-INDEX</h1>');
});

test('접두사 아래 디렉터리 요청 /blueseo-resume/projects/는 projects/index.html을 반환한다', async () => {
  const res = await rawRequest('/blueseo-resume/projects/');
  assert.equal(res.status, 200);
  assert.equal(res.body.toString(), '<h1>PROJECTS-INDEX</h1>');
  const detail = await rawRequest('/blueseo-resume/projects/sample-a/');
  assert.equal(detail.status, 200);
  assert.equal(detail.body.toString(), '<h1>DETAIL-A</h1>');
});

test('끝 슬래시 없는 디렉터리 요청은 접두사를 보존한 슬래시 경로로 301 이동한다', async () => {
  const dir = await rawRequest('/blueseo-resume/projects?x=1');
  assert.equal(dir.status, 301);
  assert.equal(dir.headers.location, '/blueseo-resume/projects/?x=1');
  const rootNoSlash = await rawRequest('/blueseo-resume');
  assert.equal(rootNoSlash.status, 301);
  assert.equal(rootNoSlash.headers.location, '/blueseo-resume/');
});

test('질의 문자열은 파일 선택에 영향을 주지 않는다', async () => {
  const res = await rawRequest('/blueseo-resume/assets/site.css?v=123');
  assert.equal(res.status, 200);
  assert.equal(res.body.toString(), 'body{color:#111}');
});

test('접두사 없는 요청은 파일이 있어도 404다', async () => {
  for (const p of ['/', '/index.html', '/assets/site.css', '/projects/', '/blueseo-resumeX/index.html']) {
    const res = await rawRequest(p);
    assert.equal(res.status, 404, `${p} → ${res.status}`);
  }
});

test('접두사 아래 없는 파일과 index.html 없는 디렉터리는 404다', async () => {
  assert.equal((await rawRequest('/blueseo-resume/missing.html')).status, 404);
  assert.equal((await rawRequest('/blueseo-resume/assets/')).status, 404);
});

test('지원 MIME과 바이트를 그대로 반환한다(html/css/js/woff2/pdf/png/svg)', async () => {
  const cases = [
    ['/blueseo-resume/index.html', /^text\/html; charset=utf-8$/i],
    ['/blueseo-resume/assets/site.css', /^text\/css; charset=utf-8$/i],
    ['/blueseo-resume/assets/print-layout.js', /^text\/javascript; charset=utf-8$/i],
    ['/blueseo-resume/assets/fonts/PretendardVariable.woff2', /^font\/woff2$/i, WOFF2],
    ['/blueseo-resume/resume.pdf', /^application\/pdf$/i, PDF],
    ['/blueseo-resume/assets/thumb.png', /^image\/png$/i, PNG],
    ['/blueseo-resume/assets/icon.svg', /^image\/svg\+xml$/i],
  ];
  for (const [p, type, bytes] of cases) {
    const res = await rawRequest(p);
    assert.equal(res.status, 200, p);
    assert.match(res.headers['content-type'] ?? '', type, p);
    if (bytes) assert.deepEqual(res.body, bytes, `${p} bytes`);
    assert.equal(Number(res.headers['content-length']), res.body.length, `${p} length`);
  }
});

test('HEAD는 본문 없이 같은 헤더를 주고, 읽기 외 메서드는 405다', async () => {
  const head = await rawRequest('/blueseo-resume/resume.pdf', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(Number(head.headers['content-length']), PDF.length);
  assert.equal(head.body.length, 0);
  const post = await rawRequest('/blueseo-resume/index.html', { method: 'POST' });
  assert.equal(post.status, 405);
});

test('루트 밖으로 나가는 경로는 403 또는 404이며 밖의 파일을 노출하지 않는다', async () => {
  const attempts = [
    '/blueseo-resume/../outside/secret.txt',
    '/blueseo-resume/assets/../../outside/secret.txt',
    '/blueseo-resume/%2e%2e/outside/secret.txt',
    '/blueseo-resume/..%2foutside%2fsecret.txt',
    '/blueseo-resume/..%5coutside%5csecret.txt',
    '/blueseo-resume/assets/..%5c..%5coutside%5csecret.txt',
    '/blueseo-resume/%00secret.txt',
    '/blueseo-resume/%E0%A4%A.txt',
  ];
  for (const p of attempts) {
    const res = await rawRequest(p);
    assert.ok([400, 403, 404].includes(res.status), `${p} → ${res.status}`);
    if (!p.includes('%00') && !p.includes('%E0')) {
      assert.ok([403, 404].includes(res.status), `${p} → ${res.status}`);
    }
    assert.ok(!res.body.toString('latin1').includes(SECRET), `${p} leaked`);
  }
});

test('루트 안의 링크가 루트 밖을 가리키면 403 또는 404다', async (t) => {
  if (!junctionMade) {
    t.skip('이 환경에서 디렉터리 링크를 만들 수 없음');
    return;
  }
  const res = await rawRequest('/blueseo-resume/escape/secret.txt');
  assert.ok([403, 404].includes(res.status), `→ ${res.status}`);
  assert.ok(!res.body.toString('latin1').includes(SECRET));
});

test('루트 밖을 가리키는 디렉터리 링크는 끝 슬래시 유무와 관계없이 이동 없이 403 또는 404다', async (t) => {
  if (!junctionMade) {
    t.skip('이 환경에서 디렉터리 링크를 만들 수 없음');
    return;
  }
  for (const p of ['/blueseo-resume/escape', '/blueseo-resume/escape?x=1', '/blueseo-resume/escape/']) {
    const res = await rawRequest(p);
    assert.ok([403, 404].includes(res.status), `${p} → ${res.status}`);
    assert.equal(res.headers.location, undefined, `${p} location`);
    assert.ok(!res.body.toString('latin1').includes(SECRET), `${p} leaked`);
  }
});

test('index.html이 루트 밖 파일을 가리키는 링크이면 403 또는 404다', async (t) => {
  if (!fileLinkMade) {
    t.skip('이 환경에서 파일 링크를 만들 수 없음');
    return;
  }
  const res = await rawRequest('/blueseo-resume/linked-page/');
  assert.ok([403, 404].includes(res.status), `→ ${res.status}`);
  assert.ok(!res.body.toString('latin1').includes(SECRET));
});

test('CLI는 URL 경로가 아닌 접두사(Git Bash 경로 변환 결과 등)를 거부하고 종료 2로 끝난다', async () => {
  const child = spawn(
    process.execPath,
    [SCRIPT, '--root', siteRoot, '--prefix', 'C:/Program Files/Git/blueseo-resume/', '--port', '0'],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let out = '';
  let err = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (err += d));
  const code = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill();
      resolve('timeout');
    }, 5000);
    child.on('exit', (c) => {
      clearTimeout(timer);
      resolve(c);
    });
  });
  assert.equal(code, 2, `exit ${code}; stdout=${out}`);
  assert.doesNotMatch(out, /Serving/);
  assert.match(err, /MSYS_NO_PATHCONV/);
});

test('CLI는 기본 loopback(127.0.0.1)에서 --root·--prefix로 서빙하고 주소를 출력한다', async () => {
  const child = spawn(process.execPath, [SCRIPT, '--root', siteRoot, '--prefix', PREFIX, '--port', '0'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    const url = await new Promise((resolve, reject) => {
      let out = '';
      let err = '';
      const timer = setTimeout(() => reject(new Error(`시작 출력 없음: ${out}${err}`)), 5000);
      child.stdout.on('data', (d) => {
        out += d;
        const m = out.match(/http:\/\/(127\.0\.0\.1):(\d+)\/blueseo-resume\//);
        if (m) {
          clearTimeout(timer);
          resolve(m);
        }
      });
      child.stderr.on('data', (d) => (err += d));
      child.on('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`조기 종료 ${code}: ${out}${err}`));
      });
    });
    assert.equal(url[1], '127.0.0.1');
    const res = await rawRequest('/blueseo-resume/projects/', { port: Number(url[2]) });
    assert.equal(res.status, 200);
    assert.equal(res.body.toString(), '<h1>PROJECTS-INDEX</h1>');
  } finally {
    child.kill();
  }
});
