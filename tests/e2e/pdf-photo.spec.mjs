// T027·T028: 프로필 사진 PDF 검증(FR-022, data-model "사진이 있으면 렌더링된 이미지도 확인").
// 실제 buildPdf(tagged PDF)로 만든 PDF를 verifyPdf 정상 진입점으로 검사한다: 정상 raster·SVG는 통과, 사진 누락은 photo-missing,
// 다른 alt 이미지는 photo-mismatch, 사진 없는 원고는 PDF 이미지와 무관하게 통과해야 한다.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test, expect, siteDir, PUBLIC_BASE } from './support/site.mjs';
import { buildPdf } from '../../scripts/build-pdf.mjs';
import { verifyPdf } from '../../scripts/verify-pdf.mjs';
import { createSiteServer } from '../../scripts/serve-site.mjs';

const SITE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="134" height="134" viewBox="0 0 134 134"><rect width="134" height="134" fill="#d5dffa"/><circle cx="67" cy="54" r="30" fill="#456ca0"/><rect x="35" y="90" width="64" height="44" rx="20" fill="#395d88"/></svg>';
const OTHER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="134" height="134" viewBox="0 0 134 134"><rect width="134" height="134" fill="#ffddcc"/><circle cx="67" cy="54" r="30" fill="#cc5500"/></svg>';

/** profile-photo 빌드 사본을 만들고 index.html을 고친다. */
function variantSite(testInfo, name, editHtml, extra = {}) {
  const dir = testInfo.outputPath(`site-${name}`);
  cpSync(siteDir('profile-photo'), dir, { recursive: true });
  const html = path.join(dir, 'index.html');
  writeFileSync(html, editHtml(readFileSync(html, 'utf8')));
  for (const [rel, content] of Object.entries(extra)) writeFileSync(path.join(dir, rel), content);
  return dir;
}

/** 사본 사이트를 접두사로 서빙하고 buildPdf로 만든다. omit이면 DOMContentLoaded에서 프로필 사진 img를 뺀다. init은 추가 초기화 스크립트. */
async function buildFromDir(browser, dir, out, { omit = false, init = null } = {}) {
  const server = createSiteServer({ root: dir, prefix: '/blueseo-resume/' });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/blueseo-resume/`;
    const wrapper = {
      async newContext() {
        const context = await browser.newContext();
        if (omit) await context.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.querySelector('#resume .profile-photo img')?.remove()));
        if (init) await context.addInitScript(init);
        return context;
      },
    };
    await buildPdf({ url, publicBase: PUBLIC_BASE, out, browser: wrapper });
    return out;
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const verifyWith = (dir, pdf) => verifyPdf({ pdf, html: path.join(dir, 'index.html'), publicBase: PUBLIC_BASE });
const codesOf = (result) => [...new Set(result.failures.map((f) => f.code))].sort();

test.describe('프로필 사진 PDF 검증', () => {
  // 여러 PDF를 실제 Chromium으로 생성·검증하므로 병렬 부하에서도 기본 30초에 걸리지 않게 한다.
  test.describe.configure({ timeout: 90_000 });

  test('profile-photo: 정상 raster PDF는 통과하고, 사진을 뺀 PDF는 photo-missing으로 실패한다', async ({ browser }, testInfo) => {
    const dir = siteDir('profile-photo');
    const present = await buildFromDir(browser, dir, testInfo.outputPath('raster-present.pdf'));
    expect((await verifyWith(dir, present)).failures).toEqual([]);
    const omitted = await buildFromDir(browser, dir, testInfo.outputPath('raster-omitted.pdf'), { omit: true });
    const r = await verifyWith(dir, omitted);
    expect(r.ok).toBe(false);
    expect(codesOf(r)).toEqual(['photo-missing']);
  });

  test('빈 alt 사진: 정상 raster는 통과하고 누락은 photo-missing으로 실패한다', async ({ browser }, testInfo) => {
    const dir = variantSite(testInfo, 'empty-alt', (html) => html.replace('alt="가상의 무늬 사진"', 'alt=""'));
    const present = await buildFromDir(browser, dir, testInfo.outputPath('empty-alt-present.pdf'));
    expect((await verifyWith(dir, present)).failures).toEqual([]);
    const omitted = await buildFromDir(browser, dir, testInfo.outputPath('empty-alt-omitted.pdf'), { omit: true });
    expect(codesOf(await verifyWith(dir, omitted))).toEqual(['photo-missing']);
  });

  test('SVG 사진: 정상 vector는 통과하고 누락은 photo-missing, 다른 alt 이미지는 photo-mismatch로 실패한다', async ({ browser }, testInfo) => {
    const svgDir = variantSite(
      testInfo,
      'svg',
      (html) => html.replace('/assets/fixtures/profile-photo.png', '/assets/fixtures/profile-svg.svg'),
      { 'assets/fixtures/profile-svg.svg': SITE_SVG },
    );
    const present = await buildFromDir(browser, svgDir, testInfo.outputPath('svg-present.pdf'));
    expect((await verifyWith(svgDir, present)).failures).toEqual([]);
    const omitted = await buildFromDir(browser, svgDir, testInfo.outputPath('svg-omitted.pdf'), { omit: true });
    expect(codesOf(await verifyWith(svgDir, omitted))).toEqual(['photo-missing']);

    const otherDir = variantSite(
      testInfo,
      'other',
      (html) => html.replace('/assets/fixtures/profile-photo.png', '/assets/fixtures/other-svg.svg').replace('alt="가상의 무늬 사진"', 'alt="다른 사진"'),
      { 'assets/fixtures/other-svg.svg': OTHER_SVG },
    );
    const otherPdf = await buildFromDir(browser, otherDir, testInfo.outputPath('other-alt.pdf'));
    expect(codesOf(await verifyWith(svgDir, otherPdf))).toEqual(['photo-mismatch']);
    expect((await verifyWith(otherDir, otherPdf)).failures).toEqual([]);
  });

  test('Q-PHOTO-01: 같은 alt 사진을 프로필 자리 밖으로 옮긴 PDF는 photo-missing으로 실패한다', async ({ browser }, testInfo) => {
    const dir = siteDir('profile-photo');
    const pdf = await buildFromDir(browser, dir, testInfo.outputPath('relocated-same-alt.pdf'), {
      init: () =>
        document.addEventListener('DOMContentLoaded', () => {
          const img = document.querySelector('#resume .profile-photo img');
          if (!img) return;
          img.remove();
          Object.assign(img.style, { position: 'absolute', left: '400px', top: '160px', width: '134.4px', height: '134.4px' });
          document.querySelector('main#resume')?.appendChild(img);
        }),
    });
    const r = await verifyWith(dir, pdf);
    expect(r.ok).toBe(false);
    expect(codesOf(r)).toEqual(['photo-missing']);
  });

  test('Q-PHOTO-02: 빈 alt 사진을 빼고 틀 안에 CSS 사각형만 그린 PDF는 photo-missing으로 실패한다', async ({ browser }, testInfo) => {
    const dir = variantSite(testInfo, 'empty-alt-decoration', (html) => html.replace('alt="가상의 무늬 사진"', 'alt=""'));
    const pdf = await buildFromDir(browser, dir, testInfo.outputPath('empty-alt-decoration.pdf'), {
      init: () =>
        document.addEventListener('DOMContentLoaded', () => {
          const img = document.querySelector('#resume .profile-photo img');
          if (!img) return;
          const box = document.createElement('span');
          box.style.cssText = 'display:block;width:60px;height:60px;background:#e00;margin:8px;';
          img.replaceWith(box);
        }),
    });
    const r = await verifyWith(dir, pdf);
    expect(r.ok).toBe(false);
    expect(codesOf(r)).toEqual(['photo-missing']);
  });

  test('빈 alt SVG 사진: 정상 vector는 PDF 기본 alt Figure로 통과하고 누락은 photo-missing으로 실패한다', async ({ browser }, testInfo) => {
    const svgDir = variantSite(
      testInfo,
      'empty-svg',
      (html) => html.replace('/assets/fixtures/profile-photo.png', '/assets/fixtures/profile-svg.svg').replace('alt="가상의 무늬 사진"', 'alt=""'),
      { 'assets/fixtures/profile-svg.svg': SITE_SVG },
    );
    const present = await buildFromDir(browser, svgDir, testInfo.outputPath('empty-svg-present.pdf'));
    expect((await verifyWith(svgDir, present)).failures).toEqual([]);
    const omitted = await buildFromDir(browser, svgDir, testInfo.outputPath('empty-svg-omitted.pdf'), { omit: true });
    expect(codesOf(await verifyWith(svgDir, omitted))).toEqual(['photo-missing']);
  });

  test('PHOTOSTRICT-01: 빈 alt 사진 틀 안에 사진과 같은 크기의 CSS 장식만 있으면 photo-missing으로 실패한다', async ({ browser }, testInfo) => {
    const dir = variantSite(testInfo, 'empty-alt-full-decoration', (html) => html.replace('alt="가상의 무늬 사진"', 'alt=""'));
    const pdf = await buildFromDir(browser, dir, testInfo.outputPath('empty-alt-full-decoration.pdf'), {
      init: () =>
        document.addEventListener('DOMContentLoaded', () => {
          const img = document.querySelector('#resume .profile-photo img');
          const frame = document.querySelector('#resume .profile-photo');
          if (!img || !frame) return;
          img.remove();
          const box = document.createElement('span');
          box.style.cssText = 'position:absolute;left:6px;top:6px;width:120px;height:120px;background:#f00;';
          frame.style.position = 'relative';
          frame.append(box);
        }),
    });
    const r = await verifyWith(dir, pdf);
    expect(r.ok).toBe(false);
    expect(codesOf(r)).toEqual(['photo-missing']);
  });

  test('PHOTOSTRICT-02: 틀 없이 사진을 옮긴 같은 alt PDF는 photo-missing으로 실패한다', async ({ browser }, testInfo) => {
    const dir = siteDir('profile-photo');
    const pdf = await buildFromDir(browser, dir, testInfo.outputPath('no-frame-shifted-same-alt.pdf'), {
      init: () =>
        document.addEventListener('DOMContentLoaded', () => {
          const img = document.querySelector('#resume .profile-photo img');
          const frame = document.querySelector('#resume .profile-photo');
          if (!img || !frame) return;
          img.remove();
          frame.remove();
          img.style.cssText = 'position:absolute;left:190px;top:100px;width:134px;height:134px;';
          document.querySelector('main#resume')?.append(img);
        }),
    });
    const r = await verifyWith(dir, pdf);
    expect(r.ok).toBe(false);
    expect(codesOf(r)).toEqual(['photo-missing']);
  });

  test('PHOTOSTRICT-03: 실제 틀 안의 작은 SVG paint는 정상 통과한다', async ({ browser }, testInfo) => {
    const smallSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="134" height="134" viewBox="0 0 134 134"><circle cx="67" cy="67" r="30" fill="#456ca0"/></svg>';
    const svgDir = variantSite(
      testInfo,
      'small-svg',
      (html) => html.replace('/assets/fixtures/profile-photo.png', '/assets/fixtures/profile-small.svg'),
      { 'assets/fixtures/profile-small.svg': smallSvg },
    );
    const present = await buildFromDir(browser, svgDir, testInfo.outputPath('small-svg-present.pdf'));
    expect((await verifyWith(svgDir, present)).failures).toEqual([]);
    const emptyDir = variantSite(
      testInfo,
      'small-empty-svg',
      (html) => html.replace('/assets/fixtures/profile-photo.png', '/assets/fixtures/profile-small.svg').replace('alt="가상의 무늬 사진"', 'alt=""'),
      { 'assets/fixtures/profile-small.svg': smallSvg },
    );
    const emptyPresent = await buildFromDir(browser, emptyDir, testInfo.outputPath('small-empty-svg-present.pdf'));
    expect((await verifyWith(emptyDir, emptyPresent)).failures).toEqual([]);
  });

  test('사진 없는 원고(profile-photo-blank)는 PDF에 이미지가 없어도 통과한다', async ({ browser }, testInfo) => {
    const dir = siteDir('profile-photo-blank');
    const pdf = await buildFromDir(browser, dir, testInfo.outputPath('no-photo.pdf'));
    expect((await verifyWith(dir, pdf)).failures).toEqual([]);
  });
});
