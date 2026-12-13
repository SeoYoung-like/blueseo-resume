#!/usr/bin/env node
// 원고 검사(T021, FR-053·054, data-model §6).
// 입력은 원고 파일만: <docs>/_data/resume.yml, <docs>/about.md, <docs>/projects/*.md (기획 폴더 NNN-*는 읽지 않는다).
// 실패(종료 1): 대표 ID 없음·중복, 프로젝트 id 없음·공백 포함·중복, YAML/front matter 파싱 오류.
// ID는 원문 그대로 대조한다(Jekyll `where`가 원문 문자열을 비교하므로 앞뒤 공백을 지우지 않는다).
// 보고만(종료 코드 영향 없음): `(더미)`가 남은 위치(YAML 경로 또는 Markdown 줄 번호)와 문구.
// 인자 오류·원고 폴더 없음은 종료 2. 보고는 stdout과 $GITHUB_STEP_SUMMARY(있을 때)에 같은 Markdown으로 쓴다.
import { readFileSync, readdirSync, existsSync, statSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument, LineCounter, isMap, isSeq, isScalar } from 'yaml';

const DUMMY = '(더미)';
const RESUME = '_data/resume.yml';

const lineLabel = (line) => `${line}행`;

/** YAML 문서를 위치 정보와 함께 읽는다. 오류가 있으면 첫 오류 줄을 돌려준다. */
function parseYaml(text, lineOffset = 0) {
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { lineCounter, prettyErrors: false });
  if (doc.errors.length > 0) {
    const err = doc.errors[0];
    const line = lineCounter.linePos(err.pos[0]).line + lineOffset;
    return { error: { line, message: err.message.split('\n')[0] } };
  }
  const lineOf = (node) => (node && node.range ? lineCounter.linePos(node.range[0]).line + lineOffset : undefined);
  return { doc, lineOf };
}

/** 문자열 스칼라를 `a.b[0].c` 경로와 함께 순회한다. */
function walkScalars(node, base, visit) {
  if (isMap(node)) {
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : String(pair.key);
      walkScalars(pair.value, base ? `${base}.${key}` : key, visit);
    }
  } else if (isSeq(node)) {
    node.items.forEach((item, i) => walkScalars(item, `${base}[${i}]`, visit));
  } else if (isScalar(node) && typeof node.value === 'string') {
    visit(base, node);
  }
}

/** Markdown 원고: front matter(줄 위치 포함)와 줄 목록. */
function readMarkdown(file) {
  const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  let front = null;
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) front = { text: lines.slice(1, end).join('\n'), startLine: 1, endLine: end + 1 };
  }
  return { lines, front };
}

function listProjectFiles(docsDir) {
  const dir = path.join(docsDir, 'projects');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => `projects/${f}`);
}

/**
 * @param {{ docsDir: string }} options
 * @returns {{ ok: boolean, errors: object[], dummies: object[], projects: {id: string, file: string, permalink: string|null}[], featured: string[] }}
 *   projects: 유효한 id를 가진 상세 원고(파일 이름순, 첫 등장만), featured: 원고의 대표 ID(원문 순서). 캡처 계획(capture-mobile)이 같은 파서 결과를 쓴다.
 */
export function checkContent({ docsDir }) {
  const errors = [];
  const dummies = [];
  const fail = (code, file, line, location, message, id) => errors.push({ code, file, line, location, message, ...(id !== undefined ? { id } : {}) });

  // 1) 이력서 YAML
  let featured = [];
  const resumePath = path.join(docsDir, RESUME);
  if (existsSync(resumePath)) {
    const parsed = parseYaml(readFileSync(resumePath, 'utf8').replace(/\r\n/g, '\n'));
    if (parsed.error) {
      fail('parse-error', RESUME, parsed.error.line, lineLabel(parsed.error.line), `YAML 파싱 오류: ${parsed.error.message}`);
    } else {
      const { doc, lineOf } = parsed;
      walkScalars(doc.contents, '', (loc, node) => {
        if (node.value.includes(DUMMY)) dummies.push({ file: RESUME, location: loc, line: lineOf(node), text: node.value });
      });
      const seq = doc.get('featured_project_ids', true);
      if (isSeq(seq)) {
        featured = seq.items.map((item, i) => ({
          id: isScalar(item) ? String(item.value) : '',
          location: `featured_project_ids[${i}]`,
          line: lineOf(item),
        }));
      }
    }
  }

  // 2) 자기소개서·프로젝트 Markdown
  const projectIds = new Map();
  const projects = [];
  for (const file of ['about.md', ...listProjectFiles(docsDir)]) {
    const abs = path.join(docsDir, file);
    if (!existsSync(abs)) continue;
    const { lines, front } = readMarkdown(abs);
    lines.forEach((line, i) => {
      if (line.includes(DUMMY)) dummies.push({ file, location: lineLabel(i + 1), line: i + 1, text: line.trim() });
    });
    if (!file.startsWith('projects/')) continue;
    if (!front) {
      fail('missing-project-id', file, 1, lineLabel(1), `프로젝트 원고에 front matter가 없습니다: ${file}`);
      continue;
    }
    const parsed = parseYaml(front.text, front.startLine);
    if (parsed.error) {
      fail('parse-error', file, parsed.error.line, lineLabel(parsed.error.line), `front matter 파싱 오류: ${parsed.error.message}`);
      continue;
    }
    const idNode = parsed.doc.get('id', true);
    const id = isScalar(idNode) && idNode.value !== null ? String(idNode.value) : '';
    if (!id.trim()) {
      fail('missing-project-id', file, front.startLine, lineLabel(front.startLine), `프로젝트 원고에 id가 없습니다: ${file}`);
      continue;
    }
    const line = parsed.lineOf(idNode);
    if (/\s/.test(id)) {
      fail('invalid-project-id', file, line, lineLabel(line), `프로젝트 id ${JSON.stringify(id)}에 공백이 있습니다. 대표 ID와 원문으로 비교하므로 공백 없이 적으세요.`, id);
      continue;
    }
    if (projectIds.has(id)) {
      const first = projectIds.get(id);
      fail('duplicate-project-id', file, line, lineLabel(line), `프로젝트 id "${id}"가 ${first.file}(${first.line}행)과 중복됩니다.`, id);
    } else {
      projectIds.set(id, { file, line });
      const permalink = parsed.doc.get('permalink');
      projects.push({ id, file, permalink: typeof permalink === 'string' && permalink.trim() ? permalink.trim() : null });
    }
  }

  // 3) 대표 ID 대조
  const seen = new Map();
  for (const f of featured) {
    if (seen.has(f.id)) {
      fail('duplicate-featured-id', RESUME, f.line, f.location, `대표 ID "${f.id}"가 ${seen.get(f.id)}와 중복됩니다.`, f.id);
      continue;
    }
    seen.set(f.id, f.location);
    if (!projectIds.has(f.id)) {
      fail('missing-featured-id', RESUME, f.line, f.location, `대표 ID "${f.id}"에 해당하는 projects/*.md 원고(id)가 없습니다.`, f.id);
    }
  }

  return { ok: errors.length === 0, errors, dummies, projects, featured: featured.map((f) => f.id) };
}

const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

/** Markdown 보고서. root는 표시용 원고 폴더 이름(예: docs). */
export function formatReport(result, { root = 'docs' } = {}) {
  const show = (file) => `${root.replace(/\\/g, '/').replace(/\/$/, '')}/${file}`;
  const out = ['## 원고 검사', ''];
  out.push(result.errors.length === 0 ? '실패 0건(통과).' : `실패 ${result.errors.length}건.`, '');
  if (result.errors.length > 0) {
    out.push('| 파일 | 위치 | 내용 |', '|---|---|---|');
    for (const e of result.errors) {
      const where = e.location.endsWith('행') || e.line === undefined ? e.location : `${e.location} (${lineLabel(e.line)})`;
      out.push(`| ${cell(show(e.file))} | ${cell(where)} | ${cell(`${e.code}: ${e.message}`)} |`);
    }
    out.push('');
  }
  out.push(`### (더미) ${result.dummies.length}건`, '');
  if (result.dummies.length > 0) {
    out.push('| 파일 | 위치(줄 또는 YAML 경로) | 문구 |', '|---|---|---|');
    for (const d of result.dummies) out.push(`| ${cell(show(d.file))} | ${cell(d.location)} | ${cell(d.text)} |`);
    out.push('');
  }
  return out.join('\n');
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--docs') args.docs = argv[++i];
    else throw new Error(`알 수 없는 인자: ${argv[i]}`);
  }
  if (!args.docs) throw new Error('--docs <원고 폴더>가 필요합니다.');
  return args;
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
    if (!existsSync(args.docs) || !statSync(args.docs).isDirectory()) throw new Error(`원고 폴더가 없습니다: ${args.docs}`);
  } catch (err) {
    console.error(`check-content: ${err.message}\n사용법: node scripts/check-content.mjs --docs docs`);
    process.exit(2);
  }
  const result = checkContent({ docsDir: args.docs });
  const report = formatReport(result, { root: args.docs });
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
