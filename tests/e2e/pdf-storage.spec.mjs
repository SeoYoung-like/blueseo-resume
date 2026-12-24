// R1-F-001(r5 FR-020): 기본 PDF 생성은 브라우저 저장소 값을 읽지 않는다. 일반 웹의 테마(시스템·사용자 저장값)와 저장소 차단 복구는 그대로다.
// 읽기 실패를 흉내 내 숨기지 않고, 실제 생성기(scripts/build-pdf.mjs)가 쓰는 컨텍스트에 기록 트랩(support/storage-probe.mjs)을 심어
// 페이지 스크립트가 localStorage·sessionStorage에 닿는 시도 자체를 센다. 대조군으로 같은 트랩이 일반 화면 열기의 테마 읽기를 잡는지 확인한다.
import { test, expect, siteDir, PUBLIC_BASE } from './support/site.mjs';
import { probeBrowser, probeContext } from './support/storage-probe.mjs';
import { buildPdf } from '../../scripts/build-pdf.mjs';
import { verifyPdf } from '../../scripts/verify-pdf.mjs';
import path from 'node:path';

const THEME_KEY = 'blueseo-resume:theme';
const verify = (name, pdf) => verifyPdf({ pdf, html: path.join(siteDir(name), 'index.html'), publicBase: PUBLIC_BASE });
const storageEntries = (state) => state.origins.flatMap((o) => o.localStorage);

test.describe('기본 PDF 생성 경로: 저장소 접근 시도 0건', () => {
  for (const fixture of ['default', 'print-article', 'resume-real']) {
    test(`${fixture}: buildPdf가 만든 컨텍스트에서 Web Storage에 닿지 않고, 컨텍스트 저장소는 비어 있으며, PDF가 검증을 통과한다`, async ({ sites, browser }, testInfo) => {
      const probe = probeBrowser(browser);
      const out = testInfo.outputPath(`${fixture}.pdf`);
      const result = await buildPdf({ url: await sites(fixture), publicBase: PUBLIC_BASE, out, browser: probe.browser });
      expect(result.fontLoaded).toBe(true);
      expect(probe.attempts, '저장소 접근 시도(호출 위치 포함)').toEqual([]);
      expect(probe.states.length, '생성기는 컨텍스트 하나를 만들었다').toBe(1);
      expect(probe.states.flatMap(storageEntries), '생성 중 저장소에 쓰이지도 않았다').toEqual([]);
      expect((await verify(fixture, out)).failures).toEqual([]);
    });
  }

  test('저장소가 접근 즉시 SecurityError를 던지는 환경(차단 모사)에서도 접근 시도가 없고 PDF를 만든다', async ({ sites, browser }, testInfo) => {
    const probe = probeBrowser(browser, { block: true });
    const out = testInfo.outputPath('blocked.pdf');
    await buildPdf({ url: await sites(), publicBase: PUBLIC_BASE, out, browser: probe.browser });
    expect(probe.attempts).toEqual([]);
    expect((await verify('default', out)).failures).toEqual([]);
  });

  test('브라우저가 실제로 저장소를 막은 문서(sandbox, 모킹 없음)에서도 접근 시도가 없고 PDF를 만든다', async ({ sites, browser }, testInfo) => {
    const probe = probeBrowser(browser, { sandbox: true });
    const out = testInfo.outputPath('sandboxed.pdf');
    await buildPdf({ url: await sites(), publicBase: PUBLIC_BASE, out, browser: probe.browser });
    expect(probe.attempts).toEqual([]);
    expect((await verify('default', out)).failures).toEqual([]);
  });
});

test.describe('대조군: 같은 트랩이 일반 웹의 테마 동작을 잡는다', () => {
  test('화면 매체로 열면 테마 저장값을 읽어 복원하고(트랩이 page-tools.js의 접근을 기록), 접근 기록이 실제로 남는다', async ({ browser, sites }) => {
    const context = await browser.newContext();
    try {
      const attempts = await probeContext(context);
      const page = await context.newPage();
      const base = await sites();
      await page.goto(base);
      await page.evaluate((k) => localStorage.setItem(k, 'dark'), THEME_KEY);
      attempts.length = 0;
      await page.reload();
      expect(await page.evaluate(() => document.documentElement.dataset.theme), '저장값 복원').toBe('dark');
      expect(attempts.length, '화면 매체로 열면 테마 저장값을 읽는다').toBeGreaterThan(0);
      expect(attempts.some((a) => a.includes('page-tools.js')), `기록에 호출 위치가 있다: ${attempts[0]}`).toBe(true);
    } finally {
      await context.close();
    }
  });

  test('인쇄 매체를 먼저 켜고 열면(생성기와 같은 방식) 같은 페이지에서 저장소에 닿지 않는다', async ({ browser, sites }) => {
    const context = await browser.newContext();
    try {
      const attempts = await probeContext(context);
      const page = await context.newPage();
      await page.emulateMedia({ media: 'print' });
      await page.goto(await sites());
      await page.evaluate(() => document.fonts.ready);
      expect(attempts).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('시스템 다크 설정과 사용자 저장값(라이트가 우선)은 화면 매체에서 그대로 적용된다', async ({ browser, sites }) => {
    const context = await browser.newContext({ colorScheme: 'dark' });
    try {
      const page = await context.newPage();
      const base = await sites();
      await page.goto(base);
      expect(await page.evaluate(() => document.documentElement.dataset.theme), '저장값 없음 → 시스템 다크').toBe('dark');
      await page.evaluate((k) => localStorage.setItem(k, 'light'), THEME_KEY);
      await page.reload();
      expect(await page.evaluate(() => document.documentElement.dataset.theme), '저장값 light 우선').toBe('light');
    } finally {
      await context.close();
    }
  });
});

// R2-F-001: 인쇄 매체로 열린 문서는 저장값을 읽지 않고 시작하므로, 화면 매체로 돌아오는 순간에 한 번 읽어 저장 테마를 복원해야 한다.
test.describe('인쇄 매체로 연 문서가 화면으로 바뀌면 저장 테마를 복원한다', () => {
  const themeOf = (page) => page.evaluate(() => document.documentElement.dataset.theme);
  /** 매체를 바꾸고 문서의 media change가 실제로 지나간 뒤 돌아온다. 페이지 스크립트의 리스너가 먼저 등록돼 있어 먼저 실행된다. */
  async function switchMedia(page, media) {
    await page.evaluate(() => {
      window.__mediaChanged = new Promise((resolve) => window.matchMedia('print').addEventListener('change', () => resolve(), { once: true }));
    });
    await page.emulateMedia({ media });
    await page.evaluate(() => window.__mediaChanged);
  }
  /** 화면에서 한 번 열어 저장값을 심은 뒤(undefined면 심지 않는다), 같은 탭을 인쇄 매체로 다시 연다. 접근 기록은 다시 열기 직전에 비운다. */
  async function openForPrint(context, sites, attempts, saved) {
    const page = await context.newPage();
    const base = await sites();
    await page.goto(base);
    if (saved !== undefined) await page.evaluate(([key, value]) => localStorage.setItem(key, value), [THEME_KEY, saved]);
    await page.emulateMedia({ media: 'print' });
    attempts.length = 0;
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    return page;
  }
  async function withContext(browser, options, run) {
    const context = await browser.newContext(options);
    try {
      const attempts = await probeContext(context);
      await run(context, attempts);
    } finally {
      await context.close();
    }
  }

  test('시스템 라이트 + 저장 다크: 인쇄 매체에서는 저장소에 닿지 않고, 화면으로 바뀌면 다크로 복원하며 다시 전환해도 한 번만 읽는다', async ({ browser, sites }) => {
    await withContext(browser, { colorScheme: 'light' }, async (context, attempts) => {
      const page = await openForPrint(context, sites, attempts, 'dark');
      expect(await themeOf(page), '인쇄 매체로 연 동안에는 저장값을 읽지 않아 시스템 라이트').toBe('light');
      expect(attempts, '화면으로 바뀌기 전 접근 0').toEqual([]);
      await switchMedia(page, 'screen');
      expect(await themeOf(page), '화면으로 바뀌면 저장값 복원').toBe('dark');
      const toggle = page.getByRole('button', { name: '다크 모드' });
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await expect(toggle).toHaveAttribute('title', '라이트 모드로 전환');
      expect(attempts.length, '복원하며 저장값을 읽는다').toBeGreaterThan(0);
      attempts.length = 0;
      await switchMedia(page, 'print');
      await switchMedia(page, 'screen');
      expect(await themeOf(page)).toBe('dark');
      expect(attempts, '복원은 한 번만 한다').toEqual([]);
    });
  });

  test('인쇄 매체인 동안 시스템이 바뀌어도 화면에서는 저장값이 우선하고, 복원 뒤의 시스템 변경도 덮지 않는다', async ({ browser, sites }) => {
    await withContext(browser, { colorScheme: 'light' }, async (context, attempts) => {
      const page = await openForPrint(context, sites, attempts, 'light');
      await page.emulateMedia({ colorScheme: 'dark' });
      await expect.poll(() => themeOf(page), { message: '아직 저장값을 읽기 전이라 시스템을 따른다' }).toBe('dark');
      expect(attempts, '시스템 변경은 저장소를 읽게 하지 않는다').toEqual([]);
      await switchMedia(page, 'screen');
      expect(await themeOf(page), '저장 라이트가 시스템 다크보다 우선').toBe('light');
      await page.emulateMedia({ colorScheme: 'light' });
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.waitForTimeout(150);
      expect(await themeOf(page), '복원 뒤 시스템 변경은 저장값을 덮지 않는다').toBe('light');
    });
  });

  for (const [label, saved] of [['저장값 없음', undefined], ['light·dark가 아닌 저장값', 'sepia']]) {
    test(`${label}: 화면으로 바뀐 뒤에도 시스템 설정을 계속 따른다`, async ({ browser, sites }) => {
      await withContext(browser, { colorScheme: 'dark' }, async (context, attempts) => {
        const page = await openForPrint(context, sites, attempts, saved);
        await switchMedia(page, 'screen');
        expect(await themeOf(page)).toBe('dark');
        await page.emulateMedia({ colorScheme: 'light' });
        await expect.poll(() => themeOf(page)).toBe('light');
        attempts.length = 0;
        await switchMedia(page, 'print');
        await switchMedia(page, 'screen');
        expect(attempts, '저장값이 없었어도 다시 읽지 않는다').toEqual([]);
      });
    });
  }

  // 저장이 실패하는 환경이어야 "저장값으로 덮었는지"가 드러난다(쓰기가 되면 저장값과 사용자 선택이 같아진다).
  // 인쇄 매체에서는 버튼이 화면에 없으므로 스크립트로 누른다: 초기 복원이 늦게 일어나도 사용자 조작이 우선한다는 경계다.
  test('화면으로 바뀌기 전에 사용자가 버튼으로 정한 테마는 이전 저장값으로 덮지 않는다(저장 쓰기 실패)', async ({ browser, sites }) => {
    await withContext(browser, { colorScheme: 'light' }, async (context, attempts) => {
      const seed = await context.newPage();
      await seed.goto(await sites());
      await seed.evaluate((key) => localStorage.setItem(key, 'light'), THEME_KEY);
      await seed.close();
      const page = await context.newPage();
      await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
      await page.emulateMedia({ media: 'print' });
      await page.goto(await sites());
      await page.locator('.theme-toggle').evaluate((button) => button.click());
      expect(await themeOf(page)).toBe('dark');
      await switchMedia(page, 'screen');
      expect(await themeOf(page), '사용자 선택(다크)이 남는다').toBe('dark');
      expect(await page.evaluate((key) => localStorage.getItem(key), THEME_KEY), '저장은 실패해 이전 값 그대로다').toBe('light');
    });
  });

  test('화면에서 먼저 연 문서는 인쇄 전후로 저장값을 다시 읽지 않고 현재 테마가 유지된다', async ({ browser, sites }) => {
    await withContext(browser, { colorScheme: 'light' }, async (context, attempts) => {
      const page = await context.newPage();
      await page.goto(await sites());
      await page.getByRole('button', { name: '다크 모드' }).click();
      await page.reload();
      expect(await themeOf(page)).toBe('dark');
      attempts.length = 0;
      await switchMedia(page, 'print');
      await switchMedia(page, 'screen');
      expect(await themeOf(page)).toBe('dark');
      expect(attempts).toEqual([]);
    });
  });

  test('실제 저장소가 막힌 문서를 인쇄 매체로 열었다가 화면으로 바꿔도 오류 없이 시스템 테마를 따르고 버튼 선택이 유지된다', async ({ browser, sites }) => {
    const probe = probeBrowser(browser, { sandbox: true });
    const context = await probe.browser.newContext({ colorScheme: 'dark' });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.emulateMedia({ media: 'print' });
      await page.goto(await sites());
      expect(probe.attempts, '화면으로 바뀌기 전 접근 0').toEqual([]);
      await switchMedia(page, 'screen');
      expect(probe.attempts.length, '화면으로 바뀌며 읽기를 시도한다').toBeGreaterThan(0);
      expect(await themeOf(page)).toBe('dark');
      await page.getByRole('button', { name: '다크 모드' }).click();
      expect(await themeOf(page)).toBe('light');
      await switchMedia(page, 'print');
      await switchMedia(page, 'screen');
      expect(await themeOf(page), '막힌 저장소를 다시 읽어 선택을 지우지 않는다').toBe('light');
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  // buildPdf는 page.pdf() 직후 컨텍스트를 닫으므로, 출력이 화면 전환을 일으켜 늦게 읽는 경우를 같은 순서로 열어 둔 채 확인한다.
  test('생성기와 같은 순서(인쇄 매체 → 열기 → 글꼴 → page.pdf) 뒤에도 저장소 접근 0이고, 화면 전환에서야 읽는다', async ({ browser, sites }) => {
    await withContext(browser, { colorScheme: 'light' }, async (context, attempts) => {
      const page = await openForPrint(context, sites, attempts, 'dark');
      const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true });
      expect(pdf.length).toBeGreaterThan(1000);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.waitForTimeout(250);
      expect(attempts, 'PDF 출력 전후 접근 0').toEqual([]);
      await switchMedia(page, 'screen');
      expect(attempts.length, '같은 트랩이 이후의 읽기는 잡는다').toBeGreaterThan(0);
    });
  });
});

test.describe('실제 저장소 차단(sandbox 문서) 웹 복구', () => {
  test('차단은 모킹이 아니라 브라우저가 던진다: window.localStorage 접근이 SecurityError', async ({ browser, sites }) => {
    const probe = probeBrowser(browser, { sandbox: true });
    const context = await probe.browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(await sites());
      const name = await page.evaluate(() => { try { void window.localStorage; return 'accessible'; } catch (error) { return error.name; } });
      expect(name).toBe('SecurityError');
    } finally {
      await context.close();
    }
  });

  test('저장소가 막혀 있어도 테마는 현재 화면에서 전환되고 인쇄 아이콘이 동작하며 오류가 없다', async ({ browser, sites }) => {
    const probe = probeBrowser(browser, { sandbox: true });
    const context = await probe.browser.newContext();
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints += 1; }; });
      await page.goto(await sites());
      const toggle = page.getByRole('button', { name: '다크 모드' });
      await toggle.click();
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
      await toggle.click();
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
      await page.getByRole('button', { name: '인쇄 / PDF 저장' }).click();
      expect(await page.evaluate(() => window.__prints)).toBe(1);
      expect(errors).toEqual([]);
      expect(probe.attempts.length, '화면 매체에서는 읽기를 시도하되 막혀도 복구한다').toBeGreaterThan(0);
    } finally {
      await context.close();
    }
  });
});
