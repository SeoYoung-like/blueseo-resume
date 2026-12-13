// T038 실행 확인: 빌드된 사이트를 실제 접두사로 서빙해 scripts/capture-mobile.mjs CLI를 실행한다(같은 Playwright Chromium).
// 원고 사례는 docs/ 원고 사본(필요 시 fixture 덮어쓰기)으로 만들고, 사이트는 scripts/build-sites.sh 결과를 쓴다.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, expect, REPO, PREFIX, siteDir } from './support/site.mjs';
import { createSiteServer } from '../../scripts/serve-site.mjs';
import { CAPTURE_FILES, OMITTED_FILE, pngSize } from '../../scripts/capture-mobile.mjs';

const SCRIPT = path.join(REPO, 'scripts', 'capture-mobile.mjs');
const ALL = Object.values(CAPTURE_FILES);

function run(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { cwd: REPO, env: { ...process.env, ...env } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (status) => resolve({ status, out }));
  });
}

/** 원고 사본: docs의 이력서·자기소개서·프로젝트 원고 + fixture 덮어쓰기, edit로 사례를 만든다. */
function docsCopy(tmp, { overlay, edit } = {}) {
  const dir = path.join(tmp, 'docs');
  for (const p of ['_data', 'about.md', 'projects']) cpSync(path.join(REPO, 'docs', p), path.join(dir, p), { recursive: true });
  if (overlay) cpSync(path.join(REPO, 'tests', 'fixtures', 'sites', overlay, '_data'), path.join(dir, '_data'), { recursive: true });
  edit?.(dir);
  return dir;
}
const pngs = (dir) => readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
const sizes = (dir) => Object.fromEntries(pngs(dir).map((f) => [f, pngSize(readFileSync(path.join(dir, f)))]));

test.describe('T038 360px 모바일 캡처 실행', () => {
  test.describe.configure({ mode: 'parallel', timeout: 90_000 });
  let tmp;
  test.beforeEach(() => {
    tmp = mkdtempSync(path.join(tmpdir(), 'capture-e2e-'));
  });
  test.afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  test('실제 원고·_site(--base 서빙): 4장 정확한 파일명, 모두 폭 360px, 상세는 첫 대표 프로젝트, 요약 기록', async () => {
    const server = createSiteServer({ root: siteDir('default'), prefix: PREFIX });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const out = path.join(tmp, 'captures');
    const summary = path.join(tmp, 'summary.md');
    try {
      const base = `http://127.0.0.1:${server.address().port}${PREFIX}`;
      const r = await run(['--base', base, '--out', out], { GITHUB_STEP_SUMMARY: summary });
      expect(r.status, r.out).toBe(0);
      expect(pngs(out)).toEqual([...ALL].sort());
      expect(readdirSync(out).sort(), '생략 사유 파일 없음').toEqual([...ALL].sort());
      for (const [f, s] of Object.entries(sizes(out))) {
        expect(s.width, f).toBe(360);
        expect(s.height, `${f} 페이지 전체`).toBeGreaterThanOrEqual(800);
      }
      expect(r.out).toContain(`${base}projects/sample-policy-rag/`);
      expect(r.out).toMatch(/4장 확인\(통과\)/);
      expect(r.out, '가로 넘침 없음(문서 폭 360px)').not.toMatch(/\| (?!360px)\d+px \|/);
      expect(readFileSync(summary, 'utf8')).toContain('## 360px 모바일 캡처');
    } finally {
      await new Promise((r) => server.close(r));
    }
  });

  test('상세 원고는 있고 대표 목록이 빈 원고(projects-empty, --site): 4장, 상세는 첫 상세 원고 파일', async () => {
    const docs = docsCopy(tmp, { overlay: 'projects-empty' });
    const out = path.join(tmp, 'captures');
    const r = await run(['--site', siteDir('projects-empty'), '--docs', docs, '--out', out]);
    expect(r.status, r.out).toBe(0);
    expect(pngs(out)).toEqual([...ALL].sort());
    expect(Object.values(sizes(out)).every((s) => s.width === 360)).toBe(true);
    expect(r.out).toMatch(/projects\/sample-policy-rag\/ \| 200/);
  });

  test('상세 원고와 대표 ID가 모두 없을 때만 3장 + 생략 사유, 이전 상세 캡처는 지움', async () => {
    const docs = docsCopy(tmp, {
      overlay: 'projects-empty',
      edit: (dir) => rmSync(path.join(dir, 'projects'), { recursive: true }),
    });
    const out = path.join(tmp, 'captures');
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, CAPTURE_FILES.detail), 'stale');
    writeFileSync(path.join(out, 'keep.txt'), '다른 파일은 그대로');
    const r = await run(['--site', siteDir('projects-empty'), '--docs', docs, '--out', out]);
    expect(r.status, r.out).toBe(0);
    expect(pngs(out)).toEqual(['360-about.png', '360-home.png', '360-projects.png']);
    expect(readFileSync(path.join(out, OMITTED_FILE), 'utf8')).toMatch(/상세 원고.*대표 ID.*생략/);
    expect(existsSync(path.join(out, 'keep.txt'))).toBe(true);
    expect(r.out).toMatch(/생략: 360-project-detail\.png/);
    expect(r.out).toMatch(/3장 확인\(통과\)/);
  });

  test('대표 ID에 상세 원고가 없으면 브라우저 전에 종료 1, ID 표시, 캡처 없음', async () => {
    const docs = docsCopy(tmp, {
      edit: (dir) => {
        const f = path.join(dir, '_data', 'resume.yml');
        writeFileSync(f, readFileSync(f, 'utf8').replace(/featured_project_ids:\r?\n/, (m) => `${m}  - ghost-project\n`));
      },
    });
    const out = path.join(tmp, 'captures');
    const r = await run(['--site', siteDir('default'), '--docs', docs, '--out', out]);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain('ghost-project');
    expect(existsSync(out)).toBe(false);
  });

  test('상세 원고의 실제 페이지가 404이면 종료 1과 주소 표시', async () => {
    const docs = docsCopy(tmp, {
      edit: (dir) => {
        const f = path.join(dir, 'projects', 'sample-policy-rag.md');
        writeFileSync(f, readFileSync(f, 'utf8').replace('permalink: /projects/sample-policy-rag/', 'permalink: /projects/not-built/'));
      },
    });
    const out = path.join(tmp, 'captures');
    const r = await run(['--site', siteDir('default'), '--docs', docs, '--out', out]);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(/페이지 응답 오류 404: http:\/\/127\.0\.0\.1:\d+\/blueseo-resume\/projects\/not-built\/ \(360-project-detail\.png\)/);
    expect(existsSync(path.join(out, CAPTURE_FILES.detail))).toBe(false);
  });
});
