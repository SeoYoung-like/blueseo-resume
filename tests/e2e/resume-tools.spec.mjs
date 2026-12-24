// T052·T025·T026: 오른쪽 아래 도구(다크 모드·인쇄), 1120px 이상 구역 링크, 첫 프로필 위 5px(FR-009·023·061, US1 AS5, US4 AS1·5).
// 인쇄 아이콘은 window.print()만 호출한다. headless Chromium은 인쇄 대화상자를 열지 않으므로 호출 횟수를 센다.
// 실제 브라우저 인쇄 미리보기와 PDF 저장은 Windows Chrome·Edge 수동 검수(T044)다.
import { test, expect, PREFIX } from './support/site.mjs';

const THEME_KEY = 'blueseo-resume:theme';
// [이름, 경로, 사이트]. 프로젝트 상세는 공개 원고의 샘플 이름에 기대지 않도록 고정 시험 프로젝트를 가진 editor-layout fixture로 연다.
const PAGES = [
  ['이력서', ''],
  ['프로젝트 목록', 'projects/'],
  ['프로젝트 상세', 'projects/sample-policy-rag/', 'editor-layout'],
  ['자기소개서', 'about/'],
  ['학습기록', 'study/'],
];
const rgb = (c) => c.match(/\d+/g).slice(0, 3).map(Number).join(',');
const LIGHT_CANVAS = '248,250,252'; // #F8FAFC
const DARK_CANVAS = '14,22,35'; // #0E1623

const canvas = (page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const theme = (page) => page.evaluate(() => document.documentElement.dataset.theme ?? null);

/** 저장소 접근이 막힌 브라우저를 흉내 낸다: window.localStorage 읽기가 SecurityError를 던진다. */
const blockStorage = (page) => page.addInitScript(() => {
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() { throw new DOMException('blocked for test', 'SecurityError'); },
  });
});

test.describe('인쇄 아이콘', () => {
  test('이력서에서만 보이고 이름이 `인쇄 / PDF 저장`이며 화면 전용 도구 안에 있다', async ({ page, sites }) => {
    await page.goto(await sites());
    const button = page.getByRole('button', { name: '인쇄 / PDF 저장' });
    await expect(button).toHaveCount(1);
    await expect(button).toBeVisible();
    expect(await button.evaluate((el) => !!el.closest('[data-screen-only]') && !el.closest('main#resume'))).toBe(true);
    const box = await button.boundingBox();
    expect(Math.min(box.width, box.height), '조작 영역 44px 이상').toBeGreaterThanOrEqual(44);
    for (const [, path, site] of PAGES.slice(1)) {
      await page.goto((await sites(site)) + path);
      await expect(page.getByRole('button', { name: '인쇄 / PDF 저장' }), path).toHaveCount(0);
    }
  });

  test('한 번 누르면 window.print()가 한 번 호출되고 저장소·화면 배치는 바뀌지 않는다', async ({ page, sites }) => {
    await page.addInitScript(() => {
      window.__prints = 0;
      window.print = () => { window.__prints += 1; };
    });
    await page.goto(await sites());
    const before = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.getByRole('button', { name: '인쇄 / PDF 저장' }).click();
    expect(await page.evaluate(() => window.__prints)).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollHeight), '화면 배치 불변').toBe(before);
    expect(await page.evaluate(() => localStorage.length), '인쇄가 저장소에 쓰지 않는다').toBe(0);
    await expect(page.locator('dialog, #print-editor, #print-output, #open-editor')).toHaveCount(0);
  });

  test('키보드 Enter·Space로도 한 번씩 호출된다', async ({ page, sites }) => {
    await page.addInitScript(() => {
      window.__prints = 0;
      window.print = () => { window.__prints += 1; };
    });
    await page.goto(await sites());
    const button = page.getByRole('button', { name: '인쇄 / PDF 저장' });
    await button.focus();
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => window.__prints)).toBe(1);
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => window.__prints)).toBe(2);
  });

  test('스크립트가 꺼지면 아이콘이 숨고 본문은 그대로 읽힌다(브라우저 인쇄 명령은 유지)', async ({ browser, sites }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      const url = await sites();
      await page.goto(url);
      const served = await (await page.request.get(url)).text();
      expect(served).toMatch(/<button[^>]*id="print-resume"[^>]*\shidden>/);
      await expect(page.locator('#print-resume')).toBeHidden();
      await expect(page.getByRole('button', { name: '다크 모드' })).toHaveCount(0);
      await expect(page.locator('main#resume h1')).toBeVisible();
      await expect(page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link')).toHaveCount(4);
    } finally {
      await context.close();
    }
  });
});

test.describe('다크 모드', () => {
  for (const [name, path, site] of PAGES) {
    test(`${name}: 버튼으로 전환하고 새로고침해도 선택이 복원된다`, async ({ page, sites }) => {
      await page.goto((await sites(site)) + path);
      const toggle = page.getByRole('button', { name: '다크 모드' });
      await expect(toggle).toHaveCount(1);
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      expect(rgb(await canvas(page))).toBe(LIGHT_CANVAS);
      await toggle.click();
      expect(await theme(page)).toBe('dark');
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      expect(rgb(await canvas(page))).toBe(DARK_CANVAS);
      expect(await page.evaluate((k) => localStorage.getItem(k), THEME_KEY)).toBe('dark');
      await page.reload();
      expect(await theme(page), '새로고침 뒤 복원').toBe('dark');
      expect(rgb(await canvas(page))).toBe(DARK_CANVAS);
      await page.getByRole('button', { name: '다크 모드' }).click();
      expect(await theme(page)).toBe('light');
      expect(await page.evaluate((k) => localStorage.getItem(k), THEME_KEY)).toBe('light');
    });
  }

  test('테마 선택만 저장하고 다른 키(인쇄 배치 등)는 만들지 않는다', async ({ page, sites }) => {
    await page.goto(await sites());
    await page.getByRole('button', { name: '다크 모드' }).click();
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([THEME_KEY]);
  });

  test('저장값이 없으면 시스템 설정을 따르고, 저장값이 있으면 저장값이 우선한다', async ({ browser, sites }) => {
    const context = await browser.newContext({ colorScheme: 'dark' });
    try {
      const page = await context.newPage();
      await page.goto(await sites());
      expect(await theme(page)).toBe('dark');
      expect(rgb(await canvas(page))).toBe(DARK_CANVAS);
      await page.evaluate((k) => localStorage.setItem(k, 'light'), THEME_KEY);
      await page.reload();
      expect(await theme(page)).toBe('light');
      expect(rgb(await canvas(page))).toBe(LIGHT_CANVAS);
      await page.evaluate((k) => localStorage.setItem(k, 'sepia'), THEME_KEY);
      await page.reload();
      expect(await theme(page), 'light·dark 외 저장값은 무시하고 시스템을 따른다').toBe('dark');
    } finally {
      await context.close();
    }
  });

  test('저장소가 막혀 있어도 현재 화면에서 전환하고 오류가 없다', async ({ page, sites }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await blockStorage(page);
    await page.goto(await sites());
    const toggle = page.getByRole('button', { name: '다크 모드' });
    await toggle.click();
    expect(await theme(page)).toBe('dark');
    await toggle.click();
    expect(await theme(page)).toBe('light');
    expect(errors).toEqual([]);
  });

  test('저장소가 막혀도 인쇄 아이콘이 동작한다', async ({ page, sites }) => {
    await blockStorage(page);
    await page.addInitScript(() => {
      window.__prints = 0;
      window.print = () => { window.__prints += 1; };
    });
    await page.goto(await sites());
    await page.getByRole('button', { name: '인쇄 / PDF 저장' }).click();
    expect(await page.evaluate(() => window.__prints)).toBe(1);
  });

  test('인쇄 매체에서는 다크 모드여도 흰 종이와 진한 글자이고 도구가 빠진다', async ({ page, sites }) => {
    await page.goto(await sites());
    await page.getByRole('button', { name: '다크 모드' }).click();
    expect(await theme(page)).toBe('dark');
    await page.emulateMedia({ media: 'print' });
    expect(rgb(await canvas(page))).toBe('255,255,255');
    expect(rgb(await page.locator('main#resume h1').evaluate((el) => getComputedStyle(el).color))).toBe('15,23,42');
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.floating-tools')).display)).toBe('none');
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.site-header')).display)).toBe('none');
  });
});

test.describe('첫 프로필 위 5px', () => {
  for (const media of ['screen', 'print']) {
    test(`${media}: #resume 시작 패딩 5px이고 이름이 본문 시작에서 5px 아래다`, async ({ page, sites }) => {
      await page.goto(await sites());
      await page.emulateMedia({ media });
      const m = await page.evaluate(async () => {
        await document.fonts.ready;
        const main = document.querySelector('main#resume');
        return {
          padding: getComputedStyle(main).paddingTop,
          gap: document.querySelector('main#resume h1').getBoundingClientRect().top - main.getBoundingClientRect().top,
        };
      });
      expect(m.padding).toBe('5px');
      expect(m.gap).toBeCloseTo(5, 1);
    });
  }
});

test.describe('1120px 이상 구역 링크', () => {
  test.use({ viewport: { width: 1280, height: 700 } });

  const tocOf = (page) => page.getByRole('navigation', { name: '이력서 구역 바로가기' });

  test('표시된 구역만 제목 없이 나열하고, 모든 링크가 실제 제목 id를 가리킨다', async ({ page, sites }) => {
    await page.goto(await sites());
    const toc = tocOf(page);
    await expect(toc).toBeVisible();
    await expect(toc.getByRole('heading')).toHaveCount(0);
    const headings = await page.locator('main#resume h2').evaluateAll((els) => els.map((e) => ({ id: e.id, text: e.textContent.trim() })));
    await expect(toc.getByRole('link')).toHaveText(headings.map((h) => h.text));
    expect(await toc.getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(headings.map((h) => `#${h.id}`));
    for (const h of headings) expect(h.id, `${h.text} 제목 id`).toMatch(/\S/);
    // 대표 프로젝트 구역은 원고의 대표 ID가 상세 원고로 풀릴 때만 있다(공개 샘플을 지우거나 대표 목록을 비워도 유효한 원고다).
    // 나머지 여섯 구역은 항상 이 순서로 정확히 있어야 하고, 대표 프로젝트가 있으면 경력과 기술 사이여야 한다.
    const texts = headings.map((h) => h.text);
    const rest = ['소개', '경력', '기술', '활동', '학력', '자격'];
    expect(texts.filter((t) => t !== '대표 프로젝트')).toEqual(rest);
    if (texts.includes('대표 프로젝트')) expect(texts).toEqual(['소개', '경력', '대표 프로젝트', '기술', '활동', '학력', '자격']);
  });

  test('editor-layout(고정 원고): 일곱 구역이 모두 제목 없이 나열되고 모든 링크가 실제 제목 id를 가리킨다', async ({ page, sites }) => {
    await page.goto(await sites('editor-layout'));
    const toc = tocOf(page);
    await expect(toc).toBeVisible();
    const headings = await page.locator('main#resume h2').evaluateAll((els) => els.map((e) => ({ id: e.id, text: e.textContent.trim() })));
    expect(headings.map((h) => h.text)).toEqual(['소개', '경력', '대표 프로젝트', '기술', '활동', '학력', '자격']);
    await expect(toc.getByRole('link')).toHaveText(headings.map((h) => h.text));
    expect(await toc.getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(headings.map((h) => `#${h.id}`));
  });

  for (const [fixture, missing] of [['no-activities', '활동'], ['projects-empty', '대표 프로젝트'], ['home-edge', '학력']]) {
    test(`${fixture}: 없는 구역(${missing})은 링크도 없고 남은 링크는 모두 존재하는 제목을 가리킨다`, async ({ page, sites }) => {
      await page.goto(await sites(fixture));
      const toc = tocOf(page);
      await expect(toc.getByRole('link', { name: missing })).toHaveCount(0);
      const headings = await page.locator('main#resume h2').evaluateAll((els) => els.map((e) => e.textContent.trim()));
      expect(headings).not.toContain(missing);
      await expect(toc.getByRole('link')).toHaveText(headings);
      const dead = await toc.getByRole('link').evaluateAll((as) => as.filter((a) => !document.getElementById(a.hash.slice(1))).map((a) => a.hash));
      expect(dead).toEqual([]);
    });
  }

  // 대표 프로젝트 구역으로 이동하므로 대표 프로젝트가 고정된 fixture로 연다(공개 원고의 대표 목록에 기대지 않는다).
  test('처음에는 첫 구역이 현재(aria-current="location")이고, 링크로 이동하면 강조가 바뀐다', async ({ page, sites }) => {
    await page.goto(await sites('editor-layout'));
    const toc = tocOf(page);
    await expect(toc.locator('[aria-current="location"]')).toHaveCount(1);
    await expect(toc.locator('[aria-current="location"]')).toHaveText('소개');
    await toc.getByRole('link', { name: '대표 프로젝트' }).click();
    await expect(page).toHaveURL(/#featured-title$/);
    await expect(toc.locator('[aria-current="location"]')).toHaveText('대표 프로젝트');
    await toc.getByRole('link', { name: '자격' }).click();
    await expect(page).toHaveURL(/#certifications-title$/);
    await expect(toc.locator('[aria-current="location"]')).toHaveText('자격');
    await expect(toc.locator('[aria-current]')).toHaveCount(1);
  });

  test('스크롤하면 현재 구역 강조가 따라 바뀌고, 맨 아래에서는 마지막 구역이 현재다', async ({ page, sites }) => {
    await page.setViewportSize({ width: 1280, height: 480 });
    await page.goto(await sites());
    const toc = tocOf(page);
    const reach = await page.evaluate(() => {
      const top = document.querySelector('#experience-title').getBoundingClientRect().top + window.scrollY - 40;
      return { top, room: document.documentElement.scrollHeight - innerHeight - top };
    });
    expect(reach.room, '경력 제목을 맨 아래에 닿지 않고 위쪽으로 올릴 수 있다').toBeGreaterThan(40);
    await page.evaluate((y) => window.scrollTo(0, y), reach.top);
    await expect(toc.locator('[aria-current="location"]')).toHaveText('경력');
    await expect(toc.locator('[aria-current]')).toHaveCount(1);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(toc.locator('[aria-current="location"]')).toHaveText('자격');
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(toc.locator('[aria-current="location"]')).toHaveText('소개');
  });

  test('오른쪽 sticky(상단 24px), 키보드 Tab·Enter로 조작하고 포커스가 보인다', async ({ page, sites }) => {
    await page.goto(await sites());
    const toc = tocOf(page);
    expect(await toc.evaluate((el) => { const s = getComputedStyle(el); return [s.position, s.top]; })).toEqual(['sticky', '24px']);
    const [tocBox, shellBox] = await Promise.all([toc.boundingBox(), page.locator('.public-shell').boundingBox()]);
    expect(tocBox.x, '구역 링크는 본문 카드 오른쪽').toBeGreaterThanOrEqual(shellBox.x + shellBox.width);
    const first = toc.getByRole('link').first();
    for (let i = 0; i < 60 && !(await first.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    const ring = await first.evaluate((el) => { const s = getComputedStyle(el); return { visible: el.matches(':focus-visible'), width: parseFloat(s.outlineWidth), style: s.outlineStyle }; });
    expect(ring).toEqual({ visible: true, width: 2, style: 'solid' });
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#experience-title$/);
  });

  test('인쇄에서는 구역 링크와 도구가 빠진다', async ({ page, sites }) => {
    await page.goto(await sites());
    await page.emulateMedia({ media: 'print' });
    await expect(tocOf(page)).toBeHidden();
    await expect(page.locator('.floating-tools')).toBeHidden();
  });
});

test.describe('1120px 미만', () => {
  for (const width of [360, 1119]) {
    test(`${width}px: 구역 링크가 숨고 레이아웃이 한 열이다`, async ({ page, sites }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(await sites());
      await expect(page.getByRole('navigation', { name: '이력서 구역 바로가기' })).toBeHidden();
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    });
  }

  test('1120px: 구역 링크가 나타나고 가로 넘침이 없다', async ({ page, sites }) => {
    await page.setViewportSize({ width: 1120, height: 800 });
    await page.goto(await sites());
    await expect(page.getByRole('navigation', { name: '이력서 구역 바로가기' })).toBeVisible();
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});

test('접두사 아래의 스크립트·스타일이 모든 페이지에서 로드된다(404·콘솔 오류 없음)', async ({ page, sites }) => {
  const failed = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [name, path, site] of PAGES) {
    await page.goto((await sites(site)) + path);
    const assets = await page.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet], script[src]')].map((el) => el.getAttribute('href') ?? el.getAttribute('src')));
    expect(assets.length, `${name} 스타일·스크립트`).toBeGreaterThanOrEqual(3);
    for (const a of assets) expect(a.startsWith(PREFIX), `${name}: ${a}`).toBe(true);
  }
  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});
