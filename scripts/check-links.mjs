#!/usr/bin/env node
// 빌드 결과 링크·기획 누출 검사(T023, FR-003·052·056, data-model §6).
// - 모든 HTML의 href·src·srcset을 모아 공개 URL(<public 원점><prefix><파일 경로>) 기준으로 해석한다.
// - 사이트 내부(같은 원점 + 접두사 아래): 퍼센트 인코딩을 풀어 파일·디렉터리(index.html)를 찾고, 조각(#id)은 대상 HTML의 id/name과 대조.
// - 접두사 없는 루트 경로(/assets/…)나 사이트 밖으로 벗어나는 상대 경로는 unprefixed.
// - 외부 호스트, 같은 호스트의 다른 저장소 경로, mailto: 등 다른 scheme은 대상이 아니다.
// - 기획 누출: 최상위 NNN-* 디렉터리, 텍스트 파일 안의 기획 표식(planning-doc-marker: blueseo-resume-planning).
// 종료 코드: 0 통과, 1 실패, 2 인자 오류. 보고는 stdout과 $GITHUB_STEP_SUMMARY(있을 때)에 같은 Markdown으로 쓴다.
import { readFileSync, readdirSync, existsSync, statSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { normalizePrefix, DEFAULTS } from './serve-site.mjs';

export const PLANNING_MARKER = 'planning-doc-marker: blueseo-resume-planning';
export const DEFAULT_PUBLIC = 'https://seoyoung-like.github.io/blueseo-resume/';
const PLANNING_DIR = /^\d{3}-/;
const TEXT_EXT = new Set(['.html', '.htm', '.md', '.markdown', '.txt', '.xml', '.json', '.css', '.js', '.yml', '.yaml']);
const OTHER_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** siteDir 아래 파일(사이트 기준 상대 경로, / 구분)과 최상위 기획 디렉터리. 이름순. */
function walk(siteDir) {
  const files = [];
  const planningDirs = [];
  const visit = (rel) => {
    const abs = path.join(siteDir, rel);
    for (const name of readdirSync(abs).sort()) {
      const childRel = rel ? `${rel}/${name}` : name;
      const st = statSync(path.join(abs, name));
      if (st.isDirectory()) {
        if (!rel && PLANNING_DIR.test(name)) planningDirs.push(`${name}/`);
        else visit(childRel);
      } else if (st.isFile()) {
        files.push(childRel);
      }
    }
  };
  visit('');
  return { files, planningDirs };
}

const HTML_SPACE = /[\t\n\f\r ]/;

/**
 * srcset 후보의 URL 목록(WHATWG HTML "parsing a srcset attribute"의 URL·descriptor 경계).
 * URL은 공백 전까지 모은다(URL 안의 쉼표 유지). URL 끝의 쉼표는 지우고 descriptor 없이 끝낸다.
 * 그 밖에는 괄호 밖 쉼표까지를 descriptor로 건너뛴다.
 */
export function srcsetUrls(input) {
  const urls = [];
  let pos = 0;
  while (pos < input.length) {
    while (pos < input.length && (HTML_SPACE.test(input[pos]) || input[pos] === ',')) pos += 1;
    const start = pos;
    while (pos < input.length && !HTML_SPACE.test(input[pos])) pos += 1;
    let url = input.slice(start, pos);
    if (url.endsWith(',')) {
      url = url.replace(/,+$/, '');
    } else {
      let inParens = false;
      while (pos < input.length) {
        const c = input[pos];
        pos += 1;
        if (c === '(') inParens = true;
        else if (c === ')') inParens = false;
        else if (c === ',' && !inParens) break;
      }
    }
    if (url) urls.push(url);
  }
  return urls;
}

function refsOf(root) {
  const refs = [];
  for (const el of root.querySelectorAll('[href], [src], [srcset]')) {
    for (const attribute of ['href', 'src']) {
      const value = el.getAttribute(attribute);
      if (value !== undefined) refs.push({ attribute, value: value.trim() });
    }
    const srcset = el.getAttribute('srcset');
    if (srcset !== undefined) {
      for (const value of srcsetUrls(srcset)) refs.push({ attribute: 'srcset', value });
    }
  }
  return refs;
}

/**
 * @param {{ siteDir: string, prefix?: string, publicBase?: string }} options
 * @returns {{ ok: boolean, failures: {page:string, attribute:string, target:string, reason:string}[], checked: number }}
 */
export function checkLinks({ siteDir, prefix = DEFAULTS.prefix, publicBase = DEFAULT_PUBLIC }) {
  const sitePrefix = normalizePrefix(prefix);
  const base = new URL(sitePrefix, publicBase);
  const failures = [];
  const fail = (page, attribute, target, reason) => failures.push({ page, attribute, target, reason });
  const { files, planningDirs } = walk(siteDir);
  const fileSet = new Set(files);
  const anchorCache = new Map();
  const parsed = new Map();
  const htmlOf = (rel) => {
    if (!parsed.has(rel)) parsed.set(rel, parse(readFileSync(path.join(siteDir, rel), 'utf8'), { comment: false }));
    return parsed.get(rel);
  };
  const anchorsOf = (rel) => {
    if (!anchorCache.has(rel)) {
      const root = htmlOf(rel);
      const names = new Set();
      for (const el of root.querySelectorAll('[id]')) names.add(el.getAttribute('id'));
      for (const el of root.querySelectorAll('a[name]')) names.add(el.getAttribute('name'));
      anchorCache.set(rel, names);
    }
    return anchorCache.get(rel);
  };
  /** 사이트 경로(접두사 뒤) → 실제 파일 경로 또는 null */
  const resolveFile = (sitePath) => {
    if (sitePath === '' || sitePath.endsWith('/')) return fileSet.has(`${sitePath}index.html`) ? `${sitePath}index.html` : null;
    if (fileSet.has(sitePath)) return sitePath;
    return fileSet.has(`${sitePath}/index.html`) ? `${sitePath}/index.html` : null;
  };

  for (const dir of planningDirs) fail(dir, '-', dir, 'planning-leak');

  let checked = 0;
  for (const page of files) {
    const ext = path.extname(page).toLowerCase();
    if (TEXT_EXT.has(ext) && readFileSync(path.join(siteDir, page), 'utf8').includes(PLANNING_MARKER)) {
      fail(page, '-', 'planning-doc-marker', 'planning-leak');
    }
    if (ext !== '.html' && ext !== '.htm') continue;
    const pageUrl = new URL(page, base);
    for (const { attribute, value } of refsOf(htmlOf(page))) {
      if (value === '' || value === '#') continue;
      const absolute = /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//');
      if (OTHER_SCHEME.test(value) && !/^https?:/i.test(value)) continue;
      if (!absolute && value.startsWith('/') && !`${value}/`.startsWith(sitePrefix) && !value.startsWith(sitePrefix)) {
        fail(page, attribute, value, 'unprefixed');
        continue;
      }
      let url;
      try {
        url = new URL(value, pageUrl);
      } catch {
        fail(page, attribute, value, 'missing');
        continue;
      }
      if (url.origin !== base.origin) continue; // 외부 호스트
      if (!`${url.pathname}/`.startsWith(base.pathname) && !url.pathname.startsWith(base.pathname)) {
        if (!absolute) fail(page, attribute, value, 'unprefixed'); // 상대 경로가 사이트 밖으로 벗어남
        continue; // 같은 호스트의 다른 저장소 경로는 대상 아님
      }
      checked += 1;
      let sitePath;
      let fragment;
      try {
        sitePath = decodeURIComponent(url.pathname.slice(base.pathname.length));
        fragment = decodeURIComponent(url.hash.replace(/^#/, ''));
      } catch {
        fail(page, attribute, value, 'missing');
        continue;
      }
      const target = resolveFile(sitePath);
      if (!target) {
        fail(page, attribute, value, 'missing');
        continue;
      }
      if (fragment && /\.html?$/i.test(target) && !anchorsOf(target).has(fragment)) {
        fail(page, attribute, value, 'missing-fragment');
      }
    }
  }
  return { ok: failures.length === 0, failures, checked };
}

const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

export function formatReport(result) {
  const out = ['## 링크·기획 누출 검사', '', `내부 참조 ${result.checked}개 검사, 실패 ${result.failures.length}건.`, ''];
  if (result.failures.length > 0) {
    out.push('| 원본 페이지 | 속성 | 대상 | 이유 |', '|---|---|---|---|');
    for (const f of result.failures) out.push(`| ${cell(f.page)} | ${cell(f.attribute)} | ${cell(f.target)} | ${cell(f.reason)} |`);
    out.push('');
  }
  return out.join('\n');
}

export function parseArgs(argv) {
  const args = { prefix: DEFAULTS.prefix, publicBase: DEFAULT_PUBLIC };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const val = argv[i + 1];
    if (key === '--site') args.siteDir = val;
    else if (key === '--prefix') args.prefix = val;
    else if (key === '--public') args.publicBase = val;
    else throw new Error(`알 수 없는 인자: ${key}`);
    i += 1;
  }
  if (!args.siteDir) throw new Error('--site <빌드 폴더>가 필요합니다.');
  args.prefix = normalizePrefix(args.prefix);
  if (!existsSync(args.siteDir) || !statSync(args.siteDir).isDirectory()) throw new Error(`빌드 폴더가 없습니다: ${args.siteDir}`);
  return args;
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`check-links: ${err.message}\n사용법: node scripts/check-links.mjs --site _site [--prefix /blueseo-resume/] [--public ${DEFAULT_PUBLIC}]`);
    process.exit(2);
  }
  const result = checkLinks(args);
  const report = formatReport(result);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
