#!/usr/bin/env node
// 기본 PDF 검증(T028, FR-022 a~d, SC-003, plan §4-4).
// (a) 파일 존재·모든 페이지 A4(595×842pt ±2) (b) 한글 추출 (c) 인쇄 대상 범위 본문 일치 (d) 링크 집합 일치·해석 불가 URI 없음.
// 인쇄 대상 범위 = HTML의 main#resume에서 [data-screen-only]·hidden·script·style을 뺀 부분.
// 본문 비교는 양쪽 모두 공백·줄바꿈을 모두 지운 문자열로 한다(PDF는 한글 단어 중간에서도 줄을 바꾸므로).
// --url-notation append이면 원본 DOM에서 각 링크 바로 뒤에 " (<공개 URL>)"을 넣은 기대 텍스트를 만든다(print.css a::after 계약).
// 종료 0 통과, 1 실패, 2 인자 오류. 보고는 stdout과 $GITHUB_STEP_SUMMARY(있을 때)에 같은 Markdown으로 쓴다.
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { toPublicUrl } from '../docs/assets/print-layout.js';
import { readPdf } from './pdf-read.mjs';
import { DEFAULT_PUBLIC } from './check-links.mjs';

const A4 = { width: 595.28, height: 841.89, tolerance: 2 };
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '0.0.0.0']);
const HANGUL = /[가-힣]/;
export const URL_NOTATIONS = ['none', 'append'];

export const squash = (s) => s.replace(/\s+/g, '');

/**
 * HTML에서 인쇄 대상 범위의 기대 본문과 링크 집합을 만든다.
 * @param {string} html
 * @param {{ publicBase: string, pageUrl?: string, urlNotation?: 'none'|'append' }} options
 * @returns {{ text: string, links: string[] }}
 */
export function expectedFromHtml(html, { publicBase, pageUrl = publicBase, urlNotation = 'none' }) {
  const main = parse(html, { comment: false }).querySelector('main#resume');
  if (!main) return { text: '', links: [] };
  for (const el of main.querySelectorAll('[data-screen-only], [hidden], script, style, template')) el.remove();
  const publicOf = (href) => toPublicUrl(href, pageUrl, publicBase);
  const out = [];
  const walk = (node) => {
    if (node.nodeType === 3) {
      out.push(node.text);
      return;
    }
    for (const child of node.childNodes) walk(child);
    if (urlNotation === 'append' && node.tagName === 'A' && node.getAttribute('href') !== undefined) out.push(` (${publicOf(node.getAttribute('href'))})`);
  };
  walk(main);
  const links = [...new Set(main.querySelectorAll('a[href]').map((a) => publicOf(a.getAttribute('href'))))];
  return { text: squash(out.join('')), links };
}

function firstDifference(expected, actual) {
  let i = 0;
  while (i < expected.length && expected[i] === actual[i]) i += 1;
  const around = (s) => `${i > 12 ? '…' : ''}${s.slice(Math.max(0, i - 12), i + 18)}${s.length > i + 18 ? '…' : ''}`;
  return `위치 ${i}: 기대 "${around(expected)}" / PDF "${around(actual)}" (기대 ${expected.length}자, PDF ${actual.length}자)`;
}

/**
 * @param {{ text: string, links: string[] }} expected expectedFromHtml 결과
 * @param {{ pages: { width: number, height: number, text: string, links: { url: string }[] }[] }} pdf readPdf 결과
 * @param {{ publicBase: string }} options
 * @returns {{ ok: boolean, failures: { code: string, page?: number, detail: string }[] }}
 */
export function comparePdf(expected, pdf, { publicBase }) {
  const failures = [];
  const fail = (code, detail, page) => failures.push({ code, ...(page ? { page } : {}), detail });
  if (pdf.pages.length === 0) fail('no-pages', 'PDF에 페이지가 없습니다.');
  pdf.pages.forEach((p, i) => {
    if (Math.abs(p.width - A4.width) > A4.tolerance || Math.abs(p.height - A4.height) > A4.tolerance) {
      fail('page-size', `${Math.round(p.width)}×${Math.round(p.height)}pt (A4 595×842pt ±2 아님)`, i + 1);
    }
  });
  const actual = squash(pdf.pages.map((p) => p.text).join(''));
  if (HANGUL.test(expected.text) && !HANGUL.test(actual)) fail('no-hangul', 'PDF에서 한글 텍스트를 추출하지 못했습니다.');
  if (actual !== expected.text) fail('text-mismatch', firstDifference(expected.text, actual));

  const pub = new URL(publicBase);
  const pdfLinks = [...new Set(pdf.pages.flatMap((p) => p.links.map((l) => l.url)))];
  if (expected.links.length > 0 && pdfLinks.length === 0) fail('no-links', 'PDF에 링크 주석이 없습니다.');
  for (const url of pdfLinks) {
    let u;
    try {
      u = new URL(url);
    } catch {
      continue;
    }
    if (LOCAL_HOSTS.has(u.hostname)) fail('local-link', url);
    else if (u.origin === pub.origin && !u.pathname.startsWith(pub.pathname)) fail('bad-prefix', url);
  }
  // 해석 불가 URI 주석(pdf.js unsafeUrl): 정상 링크가 모두 있어도 실패(fix-005 F-002). 문서 안 이동 주석은 대상 아님.
  pdf.pages.forEach((p, i) => { for (const l of p.invalidLinks ?? []) fail('invalid-link', l.unsafeUrl, i + 1); });
  for (const url of expected.links) if (!pdfLinks.includes(url)) fail('missing-link', url);
  for (const url of pdfLinks) if (!expected.links.includes(url)) fail('extra-link', url);
  return { ok: failures.length === 0, failures };
}

/**
 * @param {{ pdf: string, html: string, publicBase?: string, urlNotation?: 'none'|'append' }} options
 */
export async function verifyPdf({ pdf, html, publicBase = DEFAULT_PUBLIC, urlNotation = 'none' }) {
  if (!existsSync(pdf)) return { ok: false, pages: 0, failures: [{ code: 'missing-file', detail: pdf }] };
  const expected = expectedFromHtml(readFileSync(html, 'utf8'), { publicBase, urlNotation });
  const model = await readPdf(pdf);
  return { ...comparePdf(expected, model, { publicBase }), pages: model.pages.length };
}

export function formatReport(result) {
  const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const lines = ['## 기본 PDF 검증', ''];
  lines.push(`PDF ${result.pages ?? '-'}쪽, 실패 ${result.failures.length}건${result.ok ? '(통과)' : ''}.`);
  if (result.failures.length > 0) {
    lines.push('', '| 코드 | 쪽 | 내용 |', '|---|---|---|');
    for (const f of result.failures) lines.push(`| ${f.code} | ${f.page ?? '-'} | ${cell(f.detail)} |`);
  }
  return `${lines.join('\n')}\n`;
}

export function parseArgs(argv) {
  const args = { publicBase: DEFAULT_PUBLIC, urlNotation: 'none' };
  const keys = { '--pdf': 'pdf', '--html': 'html', '--public': 'publicBase', '--url-notation': 'urlNotation' };
  for (let i = 0; i < argv.length; i += 2) {
    if (!keys[argv[i]] || argv[i + 1] === undefined) throw new Error(`알 수 없는 인자 또는 값 없음: ${argv[i]}`);
    args[keys[argv[i]]] = argv[i + 1];
  }
  if (!args.pdf || !args.html) throw new Error('--pdf <PDF>와 --html <홈 HTML>이 필요합니다.');
  if (!URL_NOTATIONS.includes(args.urlNotation)) throw new Error(`--url-notation은 ${URL_NOTATIONS.join('|')} 중 하나입니다.`);
  if (!existsSync(args.html)) throw new Error(`HTML 파일이 없습니다: ${args.html}`);
  new URL(args.publicBase);
  return args;
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`verify-pdf: ${err.message}\n사용법: node scripts/verify-pdf.mjs --pdf _site/resume.pdf --html _site/index.html [--public ${DEFAULT_PUBLIC}] [--url-notation none|append]`);
    process.exit(2);
  }
  const result = await verifyPdf(args);
  const report = formatReport(result);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
