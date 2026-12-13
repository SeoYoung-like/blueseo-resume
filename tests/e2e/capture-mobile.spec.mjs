// T038 실행 확인: 빌드된 사이트를 실제 접두사로 서빙해 scripts/capture-mobile.mjs CLI를 실행한다(같은 Playwright Chromium).
//
// 공개 원고(docs/, _site)는 작성자가 대표 ID를 바꾸거나 샘플을 지워도 통과해야 하므로 특정 ID를 기대값에 쓰지 않는다:
// 기대 상세는 빌드된 홈의 대표 프로젝트 첫 링크(없으면 빌드된 상세 페이지 중 하나, 둘 다 없으면 3장+사유)에서 독립적으로 얻는다.
// 선택 규칙의 계약(대표 순서·빈 대표·전부 없음·없는 ID·404)은 통제한 원고 fixture(capture-*)와, build-sites.sh가 그 빌드에
// 실제로 쓴 원고 사본 _fixture-docs/<이름>/으로 검증한다(B7-F-002). 원고와 서빙 사이트가 같은 원고에서 나온다.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parse as parseHtml } from 'node-html-parser';
import { test, expect, REPO, PREFIX, siteDir } from './support/site.mjs';
import { createSiteServer } from '../../scripts/serve-site.mjs';
import { CAPTURE_FILES, OMITTED_FILE, pngSize } from '../../scripts/capture-mobile.mjs';

const SCRIPT = path.join(REPO, 'scripts', 'capture-mobile.mjs');
const ALL = Object.values(CAPTURE_FILES);
const THREE = ['360-about.png', '360-home.png', '360-projects.png'];

function run(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { cwd: REPO, env: { ...process.env, ...env } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (status) => resolve({ status, out }));
  });
}

/** build-sites.sh가 fixture 빌드에 쓴 원고 사본. 없으면 준비 실패(기능 Red 아님). */
function fixtureDocs(name) {
  const dir = path.join(REPO, '_fixture-docs', name);
  if (!existsSync(path.join(dir, '_data', 'resume.yml'))) {
    throw new Error(`빌드 원고 사본 없음: ${dir} — scripts/build-sites.sh를 Docker Ruby에서 먼저 실행한다(quickstart §1).`);
  }
  return dir;
}
function builtSite(name) {
  const dir = siteDir(name);
  if (!existsSync(path.join(dir, 'index.html'))) throw new Error(`빌드된 사이트 없음: ${dir} — scripts/build-sites.sh 먼저(quickstart §1).`);
  return dir;
}
async function serve(root) {
  const server = createSiteServer({ root, prefix: PREFIX });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${server.address().port}${PREFIX}`, close: () => new Promise((r) => server.close(r)) };
}

const norm = (s) => s.replace(/\s+/g, ' ').trim();
/** 빌드된 홈의 대표 프로젝트(원고 순서): 카드 제목과 상세 링크(사이트 루트 기준 상대 경로). */
function homeFeatured(root) {
  const doc = parseHtml(readFileSync(path.join(root, 'index.html'), 'utf8'));
  return doc.querySelectorAll('#featured article.project-row').map((row) => ({
    title: norm(row.querySelector('h3').text),
    path: row.querySelector('a.inline-link').getAttribute('href').replace(PREFIX, ''),
  }));
}
/** 빌드된 프로젝트 상세 페이지(목록 페이지 제외): projects/<이름>/index.html → projects/<이름>/. */
function builtDetails(root) {
  const dir = path.join(root, 'projects');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => statSync(path.join(dir, f)).isDirectory() && existsSync(path.join(dir, f, 'index.html')))
    .map((f) => `projects/${f}/`)
    .sort();
}
/** CLI 요약 표의 상세 캡처 행: 주소와 응답. */
function detailRow(out) {
  const m = /\| 360-project-detail\.png \| (\S+) \| (\d+) \|/.exec(out);
  return m ? { url: m[1], status: Number(m[2]) } : null;
}
const pngs = (dir) => readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
const sizes = (dir) => Object.fromEntries(pngs(dir).map((f) => [f, pngSize(readFileSync(path.join(dir, f)))]));
function expectAll360(dir) {
  for (const [f, s] of Object.entries(sizes(dir))) {
    expect(s.width, f).toBe(360);
    expect(s.height, `${f} 페이지 전체`).toBeGreaterThanOrEqual(800);
  }
}
const editResume = (docs, fn) => {
  const f = path.join(docs, '_data', 'resume.yml');
  writeFileSync(f, fn(readFileSync(f, 'utf8')));
};

test.describe('T038 360px 모바일 캡처 실행', () => {
  test.describe.configure({ mode: 'parallel', timeout: 90_000 });
  let tmp;
  test.beforeEach(() => {
    tmp = mkdtempSync(path.join(tmpdir(), 'capture-e2e-'));
  });
  test.afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  test('공개 원고·_site(--base 서빙): 상세 캡처는 빌드된 홈의 첫 대표 링크(없으면 빌드된 상세, 둘 다 없으면 3장+사유), 모두 폭 360px, 요약 기록', async () => {
    const root = builtSite('default');
    const featured = homeFeatured(root);
    const details = builtDetails(root);
    const site = await serve(root);
    const out = path.join(tmp, 'captures');
    const summary = path.join(tmp, 'summary.md');
    try {
      const r = await run(['--base', site.base, '--out', out], { GITHUB_STEP_SUMMARY: summary });
      expect(r.status, r.out).toBe(0);
      expectAll360(out);
      expect(r.out, '가로 넘침 없음(문서 폭 360px)').not.toMatch(/\| (?!360px)\d+px \|/);
      expect(readFileSync(summary, 'utf8')).toContain('## 360px 모바일 캡처');
      const row = detailRow(r.out);
      if (featured.length > 0 || details.length > 0) {
        expect(readdirSync(out).sort(), '4장, 생략 사유 파일 없음').toEqual([...ALL].sort());
        expect(r.out).toMatch(/4장 확인\(통과\)/);
        expect(row, r.out).not.toBeNull();
        expect(row.status).toBe(200);
        if (featured.length > 0) {
          // 홈 화면의 첫 대표 링크 = 캡처한 상세, 그 페이지 제목 = 홈 카드 제목
          expect(row.url).toBe(new URL(featured[0].path, site.base).href);
          const html = await (await fetch(row.url)).text();
          expect(norm(parseHtml(html).querySelector('h1').text)).toBe(featured[0].title);
        } else {
          expect(details.map((p) => new URL(p, site.base).href)).toContain(row.url);
        }
      } else {
        expect(pngs(out)).toEqual(THREE);
        expect(existsSync(path.join(out, OMITTED_FILE))).toBe(true);
        expect(row).toBeNull();
      }
    } finally {
      await site.close();
    }
  });

  test('대표 순서(capture-reorder, 같은 원고 빌드): 상세는 파일 이름순 첫째가 아니라 첫 대표 ID, 홈 첫 대표 링크와 같음', async () => {
    const root = builtSite('capture-reorder');
    const docs = fixtureDocs('capture-reorder');
    expect(readdirSync(path.join(docs, 'projects')).filter((f) => f.endsWith('.md')).sort(), '통제한 원고(공개 샘플 없음)').toEqual(['fx-cap-alpha.md', 'fx-cap-beta.md']);
    expect(homeFeatured(root).map((f) => f.path), '빌드된 홈의 대표 순서').toEqual(['projects/fx-cap-beta/', 'projects/fx-cap-alpha/']);
    const out = path.join(tmp, 'captures');
    const r = await run(['--site', root, '--docs', docs, '--out', out]);
    expect(r.status, r.out).toBe(0);
    expect(pngs(out)).toEqual([...ALL].sort());
    expectAll360(out);
    expect(detailRow(r.out)).toEqual({ url: expect.stringMatching(/\/blueseo-resume\/projects\/fx-cap-beta\/$/), status: 200 });
  });

  test('대표 목록이 비고 상세 원고는 있음(capture-featured-empty): 4장, 상세는 파일 이름순 첫 상세 원고', async () => {
    const root = builtSite('capture-featured-empty');
    const docs = fixtureDocs('capture-featured-empty');
    expect(homeFeatured(root), '빌드된 홈에 대표 없음').toEqual([]);
    expect(builtDetails(root), '빌드된 상세 페이지는 있음').toEqual(['projects/fx-cap-alpha/', 'projects/fx-cap-beta/']);
    const out = path.join(tmp, 'captures');
    const r = await run(['--site', root, '--docs', docs, '--out', out]);
    expect(r.status, r.out).toBe(0);
    expect(pngs(out)).toEqual([...ALL].sort());
    expectAll360(out);
    expect(detailRow(r.out)).toEqual({ url: expect.stringMatching(/\/blueseo-resume\/projects\/fx-cap-alpha\/$/), status: 200 });
  });

  test('상세 원고와 대표 ID가 모두 없음(capture-all-empty, 상세 페이지 없는 빌드): 3장 + 생략 사유, 이전 상세 캡처는 지움', async () => {
    const root = builtSite('capture-all-empty');
    const docs = fixtureDocs('capture-all-empty');
    expect(existsSync(path.join(docs, 'projects')) ? readdirSync(path.join(docs, 'projects')).filter((f) => f.endsWith('.md')) : [], '빌드 원고에 상세 없음').toEqual([]);
    expect(builtDetails(root), '빌드된 상세 페이지 없음').toEqual([]);
    expect(homeFeatured(root)).toEqual([]);
    const out = path.join(tmp, 'captures');
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, CAPTURE_FILES.detail), 'stale');
    writeFileSync(path.join(out, 'keep.txt'), '다른 파일은 그대로');
    const r = await run(['--site', root, '--docs', docs, '--out', out]);
    expect(r.status, r.out).toBe(0);
    expect(pngs(out)).toEqual(THREE);
    expectAll360(out);
    expect(readFileSync(path.join(out, OMITTED_FILE), 'utf8')).toMatch(/상세 원고.*대표 ID.*생략/);
    expect(existsSync(path.join(out, 'keep.txt'))).toBe(true);
    expect(r.out).toMatch(/생략: 360-project-detail\.png/);
    expect(r.out).toMatch(/3장 확인\(통과\)/);
  });

  test('대표 ID에 상세 원고가 없으면(통제 원고에 없는 ID 추가) 브라우저 전에 종료 1, ID 표시, 캡처 없음', async () => {
    const docs = path.join(tmp, 'docs');
    cpSync(fixtureDocs('capture-reorder'), docs, { recursive: true });
    editResume(docs, (t) => t.replace(/featured_project_ids:\r?\n/, (m) => `${m}  - ghost-project\n`));
    const out = path.join(tmp, 'captures');
    const r = await run(['--site', builtSite('capture-reorder'), '--docs', docs, '--out', out]);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain('ghost-project');
    expect(existsSync(out)).toBe(false);
  });

  test('첫 대표 상세 페이지가 서빙 사이트에서 404이면(같은 원고 빌드에서 그 페이지만 뺀 격리 사본) 종료 1과 주소 표시', async () => {
    const root = path.join(tmp, 'site');
    cpSync(builtSite('capture-reorder'), root, { recursive: true });
    rmSync(path.join(root, 'projects', 'fx-cap-beta'), { recursive: true });
    const out = path.join(tmp, 'captures');
    const r = await run(['--site', root, '--docs', fixtureDocs('capture-reorder'), '--out', out]);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(/페이지 응답 오류 404: http:\/\/127\.0\.0\.1:\d+\/blueseo-resume\/projects\/fx-cap-beta\/ \(360-project-detail\.png\)/);
    expect(existsSync(path.join(out, CAPTURE_FILES.detail))).toBe(false);
  });
});
