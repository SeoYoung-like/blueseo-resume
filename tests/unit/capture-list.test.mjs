// T037: 360px 모바일 캡처 목록과 존재 확인(FR-051·053, US7 AS2·4). 원고 판단은 check-content의 공용 파서 결과를 쓴다.
// fixture: tests/fixtures/content/<사례>/ = docs/ 형태의 원고 폴더. 실제 사이트 서빙 캡처는 tests/e2e/capture-mobile.spec.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, cpSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
import { checkContent } from '../../scripts/check-content.mjs';
import {
  CAPTURE_WIDTH,
  CAPTURE_FILES,
  OMITTED_FILE,
  planCaptures,
  checkCaptureFiles,
  pngSize,
} from '../../scripts/capture-mobile.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const FIX = path.join(REPO, 'tests', 'fixtures', 'content');
const SCRIPT = path.join(REPO, 'scripts', 'capture-mobile.mjs');

function withCopy(name, edit, fn) {
  const dir = mkdtempSync(path.join(tmpdir(), 'capture-list-'));
  try {
    cpSync(path.join(FIX, name), dir, { recursive: true });
    edit(dir);
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const setFeatured = (dir, ids) => {
  const file = path.join(dir, '_data', 'resume.yml');
  const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const body = ids.length ? `featured_project_ids:\n${ids.map((id) => `  - ${id}`).join('\n')}\n` : 'featured_project_ids: []\n';
  writeFileSync(file, text.replace(/featured_project_ids:\n(?: {2}- .*\n)*/, body));
};
const planOf = (dir) => planCaptures(checkContent({ docsDir: dir }));
const files = (plan) => plan.shots.map((s) => s.file);

/** 너비·높이만 다른 최소 PNG(실제 IHDR·IDAT·IEND와 CRC). */
function png(width, height = 4) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 0, 0, 0, 0], 8); // 8비트 회색조
  const raw = Buffer.alloc((width + 1) * height);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function withDir(fn) {
  const dir = mkdtempSync(path.join(tmpdir(), 'capture-files-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('파일명과 폭: 360px, 360-{home,projects,project-detail,about}.png', () => {
  assert.equal(CAPTURE_WIDTH, 360);
  assert.deepEqual(CAPTURE_FILES, {
    home: '360-home.png',
    projects: '360-projects.png',
    detail: '360-project-detail.png',
    about: '360-about.png',
  });
});

test('상세 원고와 대표 ID가 있으면 4장: 홈·목록·첫 대표 상세·자기소개서(사이트 상대 경로)', () => {
  const plan = planCaptures(checkContent({ docsDir: path.join(FIX, 'ok') }));
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.omitted, null);
  assert.deepEqual(plan.shots, [
    { key: 'home', file: '360-home.png', path: '' },
    { key: 'projects', file: '360-projects.png', path: 'projects/' },
    { key: 'detail', file: '360-project-detail.png', path: 'projects/alpha/', id: 'alpha' },
    { key: 'about', file: '360-about.png', path: 'about/' },
  ]);
});

test('상세는 대표 ID 순서의 첫째(파일 순서가 아님)', () => {
  withCopy('ok', (dir) => setFeatured(dir, ['beta', 'alpha']), (dir) => {
    const plan = planOf(dir);
    assert.equal(plan.ok, true);
    assert.deepEqual(plan.shots[2], { key: 'detail', file: '360-project-detail.png', path: 'projects/beta/', id: 'beta' });
  });
});

test('상세 원고는 있고 대표 목록이 비면 여전히 4장(첫 상세 원고 파일)', () => {
  withCopy('ok', (dir) => setFeatured(dir, []), (dir) => {
    const plan = planOf(dir);
    assert.equal(plan.ok, true);
    assert.equal(plan.omitted, null);
    assert.deepEqual(files(plan), Object.values(CAPTURE_FILES));
    assert.equal(plan.shots[2].path, 'projects/alpha/');
  });
});

test('permalink가 없는 상세 원고는 Jekyll 페이지 기본 경로(projects/<파일>.html)', () => {
  withCopy(
    'ok',
    (dir) => {
      const f = path.join(dir, 'projects', 'alpha.md');
      writeFileSync(f, readFileSync(f, 'utf8').replace(/^permalink: .*\r?\n/m, ''));
    },
    (dir) => assert.equal(planOf(dir).shots[2].path, 'projects/alpha.html'),
  );
});

test('상세 원고와 대표 ID가 모두 비면 3장 + 생략 사유', () => {
  withCopy(
    'ok',
    (dir) => {
      setFeatured(dir, []);
      rmSync(path.join(dir, 'projects'), { recursive: true });
    },
    (dir) => {
      const plan = planOf(dir);
      assert.equal(plan.ok, true);
      assert.deepEqual(files(plan), ['360-home.png', '360-projects.png', '360-about.png']);
      assert.equal(plan.omitted.file, '360-project-detail.png');
      assert.match(plan.omitted.reason, /상세 원고.*대표 ID.*없/);
    },
  );
});

test('대표 ID에 상세 원고가 없으면 계획 실패(ID 표시), 캡처 목록 없음', () => {
  const plan = planCaptures(checkContent({ docsDir: path.join(FIX, 'missing-id') }));
  assert.equal(plan.ok, false);
  assert.deepEqual(plan.shots, []);
  assert.ok(plan.errors.some((e) => e.includes('ghost')), plan.errors.join('\n'));
});

test('대표 ID는 있는데 상세 원고 폴더가 통째로 없어도 실패(3장으로 줄이지 않음)', () => {
  withCopy('ok', (dir) => rmSync(path.join(dir, 'projects'), { recursive: true }), (dir) => {
    const plan = planOf(dir);
    assert.equal(plan.ok, false);
    assert.ok(plan.errors.some((e) => e.includes('alpha')));
  });
});

test('pngSize: IHDR의 폭·높이, PNG가 아니면 null', () => {
  assert.deepEqual(pngSize(png(360, 1200)), { width: 360, height: 1200 });
  assert.equal(pngSize(Buffer.from('not a png')), null);
});

test('존재 확인: 4장 계획은 4장 모두 360px PNG여야 통과', () => {
  const plan = planCaptures(checkContent({ docsDir: path.join(FIX, 'ok') }));
  withDir((dir) => {
    for (const f of Object.values(CAPTURE_FILES)) writeFileSync(path.join(dir, f), png(360));
    assert.deepEqual(checkCaptureFiles(dir, plan), { ok: true, problems: [] });

    rmSync(path.join(dir, '360-project-detail.png'));
    const missing = checkCaptureFiles(dir, plan);
    assert.equal(missing.ok, false, '상세가 있으면 상세 캡처 필수');
    assert.deepEqual(missing.problems.map((p) => p.file), ['360-project-detail.png']);

    writeFileSync(path.join(dir, '360-project-detail.png'), png(720));
    const wide = checkCaptureFiles(dir, plan);
    assert.equal(wide.ok, false);
    assert.match(wide.problems[0].problem, /720/);

    writeFileSync(path.join(dir, '360-project-detail.png'), 'text');
    assert.equal(checkCaptureFiles(dir, plan).ok, false, 'PNG가 아님');
  });
});

test('존재 확인: 3장 계획은 3장과 생략 사유 파일, 남은 상세 캡처가 있으면 실패', () => {
  withCopy(
    'ok',
    (dir) => {
      setFeatured(dir, []);
      rmSync(path.join(dir, 'projects'), { recursive: true });
    },
    (docs) => {
      const plan = planOf(docs);
      withDir((dir) => {
        for (const f of files(plan)) writeFileSync(path.join(dir, f), png(360));
        assert.equal(checkCaptureFiles(dir, plan).ok, false, '생략 사유 파일 필요');
        writeFileSync(path.join(dir, OMITTED_FILE), plan.omitted.reason);
        assert.deepEqual(checkCaptureFiles(dir, plan), { ok: true, problems: [] });
        writeFileSync(path.join(dir, '360-project-detail.png'), png(360));
        const stale = checkCaptureFiles(dir, plan);
        assert.equal(stale.ok, false);
        assert.deepEqual(stale.problems.map((p) => p.file), ['360-project-detail.png']);
      });
    },
  );
});

test('실패한 계획은 존재 확인도 실패', () => {
  const plan = planCaptures(checkContent({ docsDir: path.join(FIX, 'missing-id') }));
  withDir((dir) => {
    for (const f of Object.values(CAPTURE_FILES)) writeFileSync(path.join(dir, f), png(360));
    assert.equal(checkCaptureFiles(dir, plan).ok, false);
  });
});

test('CLI: 인자 오류 2, 대표 ID 누락은 브라우저·서버 없이 종료 1과 ID 표시', () => {
  const run = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  assert.equal(run([]).status, 2);
  assert.equal(run(['--out', 'x']).status, 2, '--base 또는 --site 필요');
  withDir((out) => {
    const r = run(['--base', 'http://127.0.0.1:9/blueseo-resume/', '--docs', path.join(FIX, 'missing-id'), '--out', out]);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout + r.stderr, /ghost/);
    assert.equal(existsSync(path.join(out, '360-home.png')), false);
  });
});
