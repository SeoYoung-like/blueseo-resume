#!/usr/bin/env node
// 기본 PDF 생성(T028, FR-020·021, plan §4-3). 빌드된 홈을 로컬 HTTP(접두사 포함)로 열어
// 새 브라우저 컨텍스트(저장소 비어 있음) → 본문 글꼴 로드·document.fonts.ready 대기 → 이력서 이미지 로드 대기 → a[href]를 공개 URL로 재작성
// → page.pdf(A4, preferCSSPageSize, printBackground, tagged)로 저장한다. 생성 중 브라우저 저장소(localStorage 등)에 닿지 않는다(FR-020):
// 인쇄 매체를 문서를 열기 전에 켜 테마 스크립트가 저장값을 읽지 않게 하고, 이 파일도 저장소를 조회하지 않는다.
//
// 사용:
//   node scripts/build-pdf.mjs --url http://127.0.0.1:4173/blueseo-resume/ --public <공개 URL> --out _site/resume.pdf
//   node scripts/build-pdf.mjs --site _site [--prefix /blueseo-resume/] --public <공개 URL> --out _site/resume.pdf
//     (--site: 같은 프로세스에서 serve-site를 127.0.0.1 빈 포트에 띄워 쓴다)
// 종료 0 성공, 1 생성 실패(페이지 응답 오류·글꼴 미로드 포함), 2 인자 오류.
import { existsSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { toPublicUrl } from './public-url.mjs';
import { createSiteServer, normalizePrefix, DEFAULTS } from './serve-site.mjs';
import { DEFAULT_PUBLIC } from './check-links.mjs';
import { DEFAULT_PHOTO_ALT } from './verify-pdf.mjs';

const FONT = '16px "Pretendard Variable"';
const FAMILY = 'Pretendard Variable';
// 인쇄 원고에 쓰는 한글·숫자·기호. 이 글자로 불러온 FontFace가 있어야 실제 선언·로드로 본다(fix-005 F-001).
const SAMPLE = '홍길동 경력 대표 프로젝트 2024.03–2024.12 (더미)';

/**
 * @param {{ url: string, publicBase?: string, out: string, browser?: import('playwright').Browser }} options
 * @returns {Promise<{ out: string, links: number, fontLoaded: boolean }>}
 */
export async function buildPdf({ url, publicBase = DEFAULT_PUBLIC, out, browser }) {
  const ownBrowser = !browser;
  const b = browser ?? (await chromium.launch());
  const context = await b.newContext();
  try {
    const page = await context.newPage();
    // 인쇄 매체를 문서를 열기 전에 켠다. 테마 스크립트가 인쇄 매체로 열린 문서에서는 브라우저 저장소를 읽지 않는다(R1-F-001, FR-020).
    await page.emulateMedia({ media: 'print' });
    const res = await page.goto(url, { waitUntil: 'load' });
    if (!res || !res.ok()) throw new Error(`홈 응답 오류: ${res ? res.status() : '응답 없음'} ${url}`);
    // 선언이 없으면 fonts.load()는 빈 배열, check()는 true가 될 수 있어 대체 글꼴로 출력된다. 일치한 FontFace를 직접 확인한다.
    const faces = await page.evaluate(async ([font, sample]) => {
      const loaded = await document.fonts.load(font, sample);
      await document.fonts.ready;
      return loaded.map((f) => ({ family: f.family.replace(/["']/g, ''), status: f.status }));
    }, [FONT, SAMPLE]);
    const fontLoaded = faces.length > 0 && faces.every((f) => f.family === FAMILY && f.status === 'loaded');
    if (!fontLoaded) throw new Error(`본문 글꼴을 불러오지 못했습니다: ${FAMILY}(일치한 FontFace ${JSON.stringify(faces)}). 대체 글꼴로 출력하지 않습니다.`);
    // 프로필 사진(r5)이 있으면 그려진 뒤에 출력한다. 깨진 이미지를 조용히 PDF에 넣지 않고 실패시킨다(사진이 없으면 목록이 비어 통과).
    const images = await page.evaluate(async () => {
      const list = [...document.querySelectorAll('#resume img')];
      await Promise.all(list.map((img) => (img.complete ? null : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; }))));
      return list.map((img) => ({ src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0 }));
    });
    const broken = images.filter((img) => !img.ok);
    if (broken.length > 0) throw new Error(`이력서 이미지를 불러오지 못했습니다: ${broken.map((img) => img.src).join(', ')}`);
    const pageUrl = page.url();
    const hrefs = await page.$$eval('a[href]', (anchors) => anchors.map((a) => a.getAttribute('href')));
    const rewritten = hrefs.map((href) => toPublicUrl(href, pageUrl, publicBase));
    await page.$$eval('a[href]', (anchors, values) => anchors.forEach((a, i) => a.setAttribute('href', values[i])), rewritten);
    // 빈 alt 프로필 사진은 tagged PDF 구조 트리에서 Figure로 표식되지 않는다.
    // 인쇄용 DOM에만 PDF 전용 기본 alt를 넣어 실제 사진 Figure를 만들고, 화면 HTML·원고는 바꾸지 않는다.
    await page.evaluate((alt) => {
      for (const img of document.querySelectorAll('#resume .profile-photo img')) {
        if (!(img.getAttribute('alt') ?? '').trim()) img.setAttribute('alt', alt);
      }
    }, DEFAULT_PHOTO_ALT);
    const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true, tagged: true });
    writeFileSync(out, pdf);
    return { out, links: hrefs.length, fontLoaded };
  } finally {
    await context.close();
    if (ownBrowser) await b.close();
  }
}

export function parseArgs(argv) {
  const args = { publicBase: DEFAULT_PUBLIC, prefix: DEFAULTS.prefix };
  const keys = { '--url': 'url', '--site': 'site', '--prefix': 'prefix', '--public': 'publicBase', '--out': 'out' };
  for (let i = 0; i < argv.length; i += 2) {
    if (!keys[argv[i]] || argv[i + 1] === undefined) throw new Error(`알 수 없는 인자 또는 값 없음: ${argv[i]}`);
    args[keys[argv[i]]] = argv[i + 1];
  }
  if (!args.out) throw new Error('--out <PDF 경로>가 필요합니다.');
  if (Boolean(args.url) === Boolean(args.site)) throw new Error('--url 또는 --site 중 하나가 필요합니다.');
  if (args.site && (!existsSync(args.site) || !statSync(args.site).isDirectory())) throw new Error(`빌드 폴더가 없습니다: ${args.site}`);
  args.prefix = normalizePrefix(args.prefix);
  new URL(args.publicBase);
  return args;
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`build-pdf: ${err.message}\n사용법: node scripts/build-pdf.mjs (--url <홈 URL> | --site _site [--prefix /blueseo-resume/]) [--public ${DEFAULT_PUBLIC}] --out _site/resume.pdf`);
    process.exit(2);
  }
  let server;
  try {
    let { url } = args;
    if (args.site) {
      server = createSiteServer({ root: args.site, prefix: args.prefix });
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      url = `http://127.0.0.1:${server.address().port}${args.prefix}`;
    }
    const result = await buildPdf({ url, publicBase: args.publicBase, out: args.out });
    console.log(`build-pdf: ${result.out} 생성(링크 ${result.links}개 공개 URL로 재작성, 글꼴 로드 ${result.fontLoaded}).`);
  } catch (err) {
    console.error(`build-pdf: 실패 — ${err.message}`);
    process.exitCode = 1;
  } finally {
    if (server) await new Promise((r) => server.close(r));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
