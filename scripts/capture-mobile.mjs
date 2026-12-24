#!/usr/bin/env node
// 360px 모바일 캡처(T038, FR-051·053, US7 AS2·4). 공개 전에 좁은 화면을 눈으로 확인할 그림을 만든다.
//
//   node scripts/capture-mobile.mjs --site _site [--prefix /blueseo-resume/] [--docs docs] --out captures
//   node scripts/capture-mobile.mjs --base http://127.0.0.1:4173/blueseo-resume/ [--docs docs] --out captures
//     (--site: 같은 프로세스에서 serve-site를 127.0.0.1 빈 포트에 띄워 쓴다)
//
// 캡처 대상은 원고(check-content의 같은 파서 결과)로 정한다: 홈·프로젝트 목록·상세 1편·자기소개서 4장.
// 상세는 첫 대표 ID, 대표 목록이 비면 첫 상세 원고 파일. 상세 원고와 대표 ID가 모두 없을 때만 3장 + 생략 사유 파일.
// 원고 오류(대표 ID에 상세 없음 등), 페이지 응답 오류(404 포함), 필수 장수·360px PNG 미달은 종료 1. 인자 오류(같은 인자 두 번 포함)는 2.
// --out의 이전 캡처는 지우고 새로 만든다. 다른 파일은 건드리지 않는다.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContent } from './check-content.mjs';
import { createSiteServer, normalizePrefix, DEFAULTS } from './serve-site.mjs';

export const CAPTURE_WIDTH = 360;
export const CAPTURE_HEIGHT = 800; // 뷰포트 높이. 캡처는 페이지 전체(fullPage)라 PNG 높이는 페이지 길이다.
export const CAPTURE_FILES = Object.freeze({
  home: `${CAPTURE_WIDTH}-home.png`,
  projects: `${CAPTURE_WIDTH}-projects.png`,
  detail: `${CAPTURE_WIDTH}-project-detail.png`,
  about: `${CAPTURE_WIDTH}-about.png`,
});
export const OMITTED_FILE = 'omitted-project-detail.txt';
const OMIT_REASON = '상세 원고(docs/projects/*.md)와 대표 ID(featured_project_ids)가 모두 없어 프로젝트 상세 캡처를 생략했습니다.';
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** 상세 원고의 사이트 상대 경로: permalink, 없으면 Jekyll 페이지 기본 경로(projects/<파일>.html). */
function detailPath(project) {
  if (project.permalink) return project.permalink.replace(/^\/+/, '');
  return project.file.replace(/\.md$/, '.html');
}

/**
 * 캡처 계획. content는 checkContent({ docsDir }) 결과다.
 * @returns {{ ok: boolean, errors: string[], shots: {key: string, file: string, path: string, id?: string}[], omitted: {file: string, reason: string} | null }}
 */
export function planCaptures(content) {
  if (!content.ok) {
    const errors = content.errors.map((e) => `${e.file} ${e.location}: ${e.code}: ${e.message}`);
    return { ok: false, errors, shots: [], omitted: null };
  }
  const byId = new Map(content.projects.map((p) => [p.id, p]));
  const detail = content.featured.length > 0 ? byId.get(content.featured[0]) : content.projects[0];
  if (content.featured.length > 0 && !detail) {
    // checkContent가 막는 경우지만, 계획만으로도 대표 ID 누락을 3장으로 줄이지 않는다.
    return { ok: false, errors: [`대표 ID "${content.featured[0]}"에 해당하는 상세 원고가 없습니다.`], shots: [], omitted: null };
  }
  const shots = [
    { key: 'home', file: CAPTURE_FILES.home, path: '' },
    { key: 'projects', file: CAPTURE_FILES.projects, path: 'projects/' },
  ];
  if (detail) shots.push({ key: 'detail', file: CAPTURE_FILES.detail, path: detailPath(detail), id: detail.id });
  shots.push({ key: 'about', file: CAPTURE_FILES.about, path: 'about/' });
  return { ok: true, errors: [], shots, omitted: detail ? null : { file: CAPTURE_FILES.detail, reason: OMIT_REASON } };
}

/** PNG IHDR의 폭·높이. PNG가 아니면 null. */
export function pngSize(buffer) {
  if (buffer.length < 24 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE) || buffer.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/**
 * 존재 확인: 계획의 캡처가 모두 360px 폭 PNG로 있고, 생략한 경우 사유 파일이 있으며 남은 상세 캡처가 없어야 한다.
 * @returns {{ ok: boolean, problems: {file: string, problem: string}[] }}
 */
export function checkCaptureFiles(dir, plan) {
  const problems = [];
  if (!plan.ok) return { ok: false, problems: [{ file: '-', problem: `캡처 계획 실패: ${plan.errors.join(' / ')}` }] };
  for (const shot of plan.shots) {
    const file = path.join(dir, shot.file);
    if (!existsSync(file)) {
      problems.push({ file: shot.file, problem: '파일 없음' });
      continue;
    }
    const size = pngSize(readFileSync(file));
    if (!size) problems.push({ file: shot.file, problem: 'PNG가 아님' });
    else if (size.width !== CAPTURE_WIDTH) problems.push({ file: shot.file, problem: `폭 ${size.width}px(기대 ${CAPTURE_WIDTH}px)` });
  }
  if (plan.omitted) {
    if (!existsSync(path.join(dir, OMITTED_FILE))) problems.push({ file: OMITTED_FILE, problem: '생략 사유 파일 없음' });
    if (existsSync(path.join(dir, plan.omitted.file))) problems.push({ file: plan.omitted.file, problem: '생략했는데 이전 상세 캡처가 남음' });
  }
  return { ok: problems.length === 0, problems };
}

/**
 * 계획대로 캡처해 outDir에 놓는다. 이전 캡처와 생략 사유 파일은 먼저 지운다.
 * @returns {Promise<{ results: {file: string, url: string, status: number, width: number, height: number, scrollWidth: number}[] }>}
 */
export async function captureMobile({ baseUrl, outDir, plan, browser }) {
  if (!plan.ok) throw new Error(`캡처 계획 실패: ${plan.errors.join(' / ')}`);
  mkdirSync(outDir, { recursive: true });
  for (const name of [...Object.values(CAPTURE_FILES), OMITTED_FILE]) rmSync(path.join(outDir, name), { force: true });
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const ownBrowser = !browser;
  const { chromium } = ownBrowser ? await import('playwright') : {};
  const b = browser ?? (await chromium.launch());
  const context = await b.newContext({ viewport: { width: CAPTURE_WIDTH, height: CAPTURE_HEIGHT }, deviceScaleFactor: 1 });
  const results = [];
  try {
    const page = await context.newPage();
    for (const shot of plan.shots) {
      const url = new URL(shot.path, base).href;
      const res = await page.goto(url, { waitUntil: 'load' });
      if (!res || !res.ok()) throw new Error(`페이지 응답 오류 ${res ? res.status() : '응답 없음'}: ${url} (${shot.file})`);
      await page.evaluate(() => document.fonts.ready);
      const file = path.join(outDir, shot.file);
      await page.screenshot({ path: file, fullPage: true });
      const size = pngSize(readFileSync(file));
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      results.push({ file: shot.file, url, status: res.status(), width: size?.width ?? 0, height: size?.height ?? 0, scrollWidth });
    }
  } finally {
    await context.close();
    if (ownBrowser) await b.close();
  }
  if (plan.omitted) writeFileSync(path.join(outDir, OMITTED_FILE), `${plan.omitted.reason}\n`);
  return { results };
}

export function formatSummary({ plan, results = [], check, error }) {
  const out = [`## ${CAPTURE_WIDTH}px 모바일 캡처`, ''];
  if (!plan.ok) {
    out.push('실패: 원고 오류로 캡처하지 않았습니다.', '', ...plan.errors.map((e) => `- ${e}`));
    return out.join('\n');
  }
  if (results.length > 0) {
    out.push('| 파일 | 주소 | 응답 | PNG 크기 | 문서 폭 |', '|---|---|---|---|---|');
    for (const r of results) out.push(`| ${r.file} | ${r.url} | ${r.status} | ${r.width}×${r.height} | ${r.scrollWidth}px |`);
    out.push('');
  }
  if (plan.omitted) out.push(`생략: ${plan.omitted.file} — ${plan.omitted.reason}`, '');
  if (error) out.push(`실패: ${error}`);
  else if (check) out.push(check.ok ? `${plan.shots.length}장 확인(통과).` : `실패: ${check.problems.map((p) => `${p.file} ${p.problem}`).join(', ')}`);
  return out.join('\n');
}

/** 같은 인자를 두 번 주면 던진다. */
export function parseArgs(argv) {
  const args = { prefix: DEFAULTS.prefix };
  const keys = { '--base': 'base', '--site': 'site', '--prefix': 'prefix', '--docs': 'docs', '--out': 'out' };
  const given = new Set();
  for (let i = 0; i < argv.length; i += 2) {
    const key = Object.hasOwn(keys, argv[i]) ? keys[argv[i]] : undefined;
    if (!key || argv[i + 1] === undefined) throw new Error(`알 수 없는 인자 또는 값 없음: ${argv[i]}`);
    if (given.has(key)) throw new Error(`같은 인자를 두 번 줄 수 없습니다: ${argv[i]}`);
    given.add(key);
    args[key] = argv[i + 1];
  }
  if (!args.out) throw new Error('--out <캡처 폴더>가 필요합니다.');
  if (Boolean(args.base) === Boolean(args.site)) throw new Error('--base 또는 --site 중 하나가 필요합니다.');
  if (args.base) new URL(args.base);
  args.docs ??= 'docs';
  args.prefix = normalizePrefix(args.prefix);
  for (const [what, dir] of [['빌드 폴더', args.site], ['원고 폴더', args.docs]]) {
    if (dir && !(existsSync(dir) && statSync(dir).isDirectory())) throw new Error(`${what}가 없습니다: ${dir}`);
  }
  return args;
}

const USAGE = '사용법: node scripts/capture-mobile.mjs (--site _site [--prefix /blueseo-resume/] | --base <사이트 URL>) [--docs docs] --out captures';

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`capture-mobile: ${err.message}\n${USAGE}`);
    process.exit(2);
  }
  const plan = planCaptures(checkContent({ docsDir: args.docs }));
  if (!plan.ok) {
    console.log(formatSummary({ plan }));
    process.exit(1);
  }
  let server;
  let results = [];
  let outcome;
  try {
    let baseUrl = args.base;
    if (args.site) {
      server = createSiteServer({ root: args.site, prefix: args.prefix });
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      baseUrl = `http://127.0.0.1:${server.address().port}${args.prefix}`;
    }
    ({ results } = await captureMobile({ baseUrl, outDir: args.out, plan }));
    outcome = { check: checkCaptureFiles(args.out, plan) };
  } catch (err) {
    outcome = { error: err.message };
  } finally {
    if (server) await new Promise((r) => server.close(r));
  }
  console.log(formatSummary({ plan, results, ...outcome }));
  process.exitCode = outcome.check?.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
