// T053(FR-005, US2 AS5·AS6, planning/08 "프로젝트 이동과 미리보기"): 홈 대표 프로젝트와 목록 카드의 항목 전체 진입, 키보드·터치,
// 독립 외부 링크, 포인터 옆 미리보기(값이 있는 필드만, 화면 경계 위치 조정, 패널로 이동, 이탈·Esc·스크롤·리사이즈 종료)를 검증한다.
// fixture `project-preview`: 미리보기 필드 조합이 다른 프로젝트 열 개(전체 / 팀만 / 썸네일만 / 없음 / 아주 긴 목록 + 배열 값 처리 다섯 개).
// 실제 빌드 사이트를 /blueseo-resume/ 접두사로 서빙해 접두사·자산 경로까지 함께 본다. 폭은 360·768·1280.
import { test, expect, PREFIX, readProjects, expectedTitle } from './support/site.mjs';

const FIX = 'project-preview';
const IDS = ['fx-pv-all', 'fx-pv-team', 'fx-pv-thumb', 'fx-pv-none', 'fx-pv-long', 'fx-pv-blank', 'fx-pv-blank-mix', 'fx-pv-mixed', 'fx-pv-single', 'fx-pv-scalar'];
const SURFACES = {
  home: { path: '', entry: '#featured .project-row' },
  list: { path: 'projects/', entry: 'main .project-card' },
};
const WIDTHS = [360, 768, 1280];
const GAP = 14; // 진입점과 패널 사이(design-system 동작)
const INSET = 12; // 창 끝과 패널 사이 최소 여백
const TOL = 1.5; // 소수 픽셀 반올림 허용(px)
const detailPath = (id) => `${PREFIX}projects/${id}/`;
const projects = readProjects(FIX);

async function open(page, sites, surface, { width = 1280, height = 900 } = {}) {
  await page.setViewportSize({ width, height });
  await page.goto(`${await sites(FIX)}${SURFACES[surface].path}`);
  await page.evaluate(() => document.fonts.ready);
}
const entryOf = (page, surface, id) =>
  page.locator(SURFACES[surface].entry).filter({ has: page.locator(`a.project-destination[href="${detailPath(id)}"]`) });
const previewOf = (entry) => entry.locator('.project-preview');
const visiblePanels = (page) => page.locator('.project-preview:not([hidden])');

/** 항목 위의 한 점에 마우스를 처음 올린다(그 좌표가 pointerenter의 진입점이다). */
async function enterAt(page, x, y) {
  await page.mouse.move(2, 2);
  await page.mouse.move(x, y);
}
async function box(locator) {
  const b = await locator.boundingBox();
  expect(b, '요소 위치').toBeTruthy();
  return b;
}
/**
 * 항목을 화면 세로 가운데로 올린다(창 가장자리·오른쪽 아래 도구와 겹치지 않게). Chromium은 스크롤 뒤에 가짜 mousemove를 보내고
 * scroll 이벤트를 그 직후에 전달하므로, 패널을 열기 전에 두 가지가 모두 지나가길 기다린다(스크롤하면 닫히는 것이 제품 동작이다).
 */
async function center(entry, block = 'center') {
  await entry.evaluate((el, where) => new Promise((resolve) => {
    el.scrollIntoView({ block: where });
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }), block);
  await entry.page().waitForTimeout(150);
}
/** 항목 안 제목 글자 위의 한 점. 홈 첫 행의 섹션 제목('대표 프로젝트')은 항목 덮개 밖이라 이 점이 아니다. */
async function titlePoint(entry, dx = 40) {
  const b = await box(entry.locator('a.project-destination'));
  return { x: b.x + Math.min(dx, b.width / 2), y: b.y + b.height / 2 };
}
/** 항목을 가운데로 올리고 제목 위에 마우스를 올린다. 진입점 좌표를 돌려준다. */
async function hoverTitle(page, entry, dx = 40) {
  await center(entry);
  const point = await titlePoint(entry, dx);
  await enterAt(page, point.x, point.y);
  return point;
}

/**
 * 패널을 닫는 사용자 동작 셋: Esc, 창 크기, 스크롤. 스크롤은 실제로 움직였는지 확인한다(맨 아래면 반대 방향으로 2px).
 * 창 크기는 폭만 1px 바꿔 레이아웃은 거의 그대로 둔다.
 */
const CLOSERS = {
  Esc: (page) => page.keyboard.press('Escape'),
  resize: (page) => page.setViewportSize({ width: 1279, height: page.viewportSize().height }),
  scroll: async (page) => {
    const moved = await page.evaluate(() => { const y = window.scrollY; window.scrollBy(0, 2); if (window.scrollY === y) window.scrollBy(0, -2); return window.scrollY !== y; });
    expect(moved, '실제로 스크롤됐다(scroll 이벤트가 발생한다)').toBe(true);
  },
};
/**
 * 160ms 유예 타이머를 시험이 직접 흘리도록 시계를 세운다(install만 하면 시간이 그대로 흐른다). Playwright 시계는 rAF도 가짜로 바꾸므로
 * center()처럼 rAF를 기다리는 준비는 이 함수보다 먼저 끝내 둔다.
 */
async function freezeClock(page) {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 10_000);
}
/** 좌표가 어느 항목(행·카드)에도 속하지 않는 빈 곳인지. */
const outsideEveryEntry = (page, x, y) =>
  page.evaluate(([px, py]) => !document.elementFromPoint(px, py)?.closest('.project-row, .project-card, .project-preview'), [x, y]);

test.describe('항목 전체 진입(제목 링크 하나가 항목 전체를 덮는다)', () => {
  for (const surface of Object.keys(SURFACES)) {
    test(`${surface}: 항목은 원고 순서, 항목마다 제목 링크가 상세 하나로 가며 별도 '상세 보기' 링크·문구가 없다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      const rows = page.locator(SURFACES[surface].entry);
      await expect(rows).toHaveCount(IDS.length);
      const hrefs = await rows.locator('a.project-destination').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      expect(hrefs, '접두사 포함 상세 주소, 원고 순서').toEqual(IDS.map(detailPath));
      for (const id of IDS) {
        const entry = entryOf(page, surface, id);
        await expect(entry.locator(`a[href="${detailPath(id)}"]`), '상세로 가는 링크는 항목당 하나').toHaveCount(1);
        await expect(entry.locator('a.project-destination')).toHaveText(expectedTitle(projects.get(id)));
        await expect(entry.locator('h2 a.project-destination, h3 a.project-destination'), '제목(h2·h3) 안의 링크').toHaveCount(1);
      }
      await expect(page.getByText('상세 보기')).toHaveCount(0);
      await expect(page.locator('a.inline-link')).toHaveCount(0);
    });
  }

  for (const surface of Object.keys(SURFACES)) {
    for (const width of WIDTHS) {
      test(`${surface} ${width}px: 항목 안 어디를 눌러도(제목·요약·빈 여백) 같은 상세로 간다`, async ({ page, sites }) => {
        for (const id of ['fx-pv-all', 'fx-pv-none']) {
          await open(page, sites, surface, { width });
          const entry = entryOf(page, surface, id);
          await center(entry);
          const b = await box(entry);
          // 항목 상자 안의 3×3 격자 점은 제목 링크가 받는다. 독립 외부 링크와 첫 행의 섹션 제목(덮개 밖)은 뺀다.
          const skip = await entry.locator('.project-links a, .section-lead-title').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }));
          const hits = await page.evaluate(([b2, skipRects]) => {
            const out = [];
            for (const fx of [0.06, 0.5, 0.94]) for (const fy of [0.08, 0.5, 0.92]) {
              const x = b2.x + b2.width * fx; const y = b2.y + b2.height * fy;
              if (skipRects.some((r) => x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1)) continue;
              out.push({ x, y, href: document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href') ?? null });
            }
            return out;
          }, [b, skip]);
          expect(hits.length).toBeGreaterThan(3);
          for (const h of hits) expect(h.href, `${id} (${Math.round(h.x)},${Math.round(h.y)})에서 받는 링크`).toBe(detailPath(id));
          // 실제 클릭(눌러 보고 다시 열어 다음 위치): 제목 글자, 요약 글자, 오른쪽 아래 빈 여백
          const picks = [
            async () => { const t = await titlePoint(entry, 20); return t; },
            async () => { const tb = await box(entry.getByText(projects.get(id).summary)); return { x: tb.x + 20, y: tb.y + tb.height / 2 }; },
            async () => ({ x: b.x + b.width - 6, y: b.y + b.height - 6 }),
          ];
          for (const [index, pick] of picks.entries()) {
            if (index > 0) { await open(page, sites, surface, { width }); await center(entry); }
            const point = await pick();
            await page.mouse.click(point.x, point.y);
            await expect(page, `${id} ${['제목', '요약', '빈 여백'][index]}`).toHaveURL(new RegExp(`${detailPath(id)}$`));
          }
        }
      });
    }
  }

  test('home: 첫 행 위의 섹션 제목 \'대표 프로젝트\'는 항목 덮개 밖이라 눌러도 이동하지 않고 미리보기도 열지 않는다', async ({ page, sites }) => {
    await open(page, sites, 'home');
    const heading = page.locator('#featured-title');
    await heading.scrollIntoViewIfNeeded();
    const b = await box(heading);
    await enterAt(page, b.x + 20, b.y + b.height / 2);
    await page.waitForTimeout(250);
    await expect(visiblePanels(page)).toHaveCount(0);
    await page.mouse.click(b.x + 20, b.y + b.height / 2);
    await page.waitForTimeout(250);
    expect(page.url()).toBe(`${await sites(FIX)}`);
    // 제목 링크 쪽으로 내려오면 그때부터 미리보기가 열린다.
    const entry = entryOf(page, 'home', 'fx-pv-all');
    const t = await titlePoint(entry);
    await page.mouse.move(t.x, t.y, { steps: 3 });
    await expect(previewOf(entry)).toBeVisible();
  });

  test('list: 썸네일을 눌러도 상세로 간다', async ({ page, sites }) => {
    await open(page, sites, 'list');
    const entry = entryOf(page, 'list', 'fx-pv-all');
    const b = await box(entry.locator('figure'));
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expect(page).toHaveURL(new RegExp(`${detailPath('fx-pv-all')}$`));
  });
});

test.describe('터치: 눌러서 이동하고 미리보기는 없다', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });
  for (const surface of Object.keys(SURFACES)) {
    test(`${surface}: 요약을 탭하면 상세로 가고, 호버 매체가 없어 패널이 열리지 않는다`, async ({ page, sites }) => {
      await page.goto(`${await sites(FIX)}${SURFACES[surface].path}`);
      const entry = entryOf(page, surface, 'fx-pv-all');
      await entry.scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)).toBe(false);
      // 터치 장치에서 마우스 형식 pointerenter가 와도 호버 매체 조건이 막는다.
      await entry.locator('a.project-destination').evaluate((el) => el.dispatchEvent(new PointerEvent('pointerover', { pointerType: 'mouse', bubbles: true, clientX: 40, clientY: 200 })));
      await page.waitForTimeout(150);
      await expect(visiblePanels(page)).toHaveCount(0);
      await expect(entry.locator('.project-preview'), '패널을 만들지도 않는다').toHaveCount(0);
      const t = await box(entry.getByText(projects.get('fx-pv-all').summary));
      await page.touchscreen.tap(t.x + 20, t.y + t.height / 2);
      await expect(page).toHaveURL(new RegExp(`${detailPath('fx-pv-all')}$`));
    });
  }
});

test.describe('JS 비활성: 정적 HTML과 CSS만으로 항목 전체가 상세 링크다', () => {
  for (const surface of Object.keys(SURFACES)) {
    test(`${surface}: 스크립트 없이도 제목·요약을 누르면 같은 상세로 가고, 마우스를 올려도 패널이 생기지 않는다`, async ({ browser, sites }) => {
      const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
      try {
        const page = await context.newPage();
        const url = `${await sites(FIX)}${SURFACES[surface].path}`;
        const summary = projects.get('fx-pv-all').summary;
        for (const target of ['제목', '요약']) {
          await page.goto(url);
          const entry = entryOf(page, surface, 'fx-pv-all');
          await entry.scrollIntoViewIfNeeded();
          const spot = target === '제목' ? await titlePoint(entry) : await (async () => { const t = await box(entry.getByText(summary)); return { x: t.x + 20, y: t.y + t.height / 2 }; })();
          await page.mouse.move(spot.x, spot.y);
          await page.waitForTimeout(200);
          await expect(entry.locator('.project-preview'), '스크립트가 없으니 패널을 만들지 않는다(원본 template은 화면에 보이지 않는다)').toHaveCount(0);
          await page.mouse.click(spot.x, spot.y);
          await expect(page, `${target}을 누르면`).toHaveURL(new RegExp(`${detailPath('fx-pv-all')}$`));
        }
      } finally {
        await context.close();
      }
    });
  }
});

test.describe('키보드: Tab으로 제목 링크에 가고 Enter로 열린다', () => {
  async function tabTo(page, selector, limit = 40) {
    for (let i = 0; i < limit; i += 1) {
      await page.keyboard.press('Tab');
      if (await page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector)) return i + 1;
    }
    throw new Error(`Tab ${limit}번 안에 ${selector}에 닿지 않음`);
  }
  for (const surface of Object.keys(SURFACES)) {
    test(`${surface}: 제목 링크가 초점을 받고 항목 전체에 초점 표시가 보이며 Enter로 상세가 열린다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      await tabTo(page, `a.project-destination[href="${detailPath('fx-pv-all')}"]`);
      const ring = await page.evaluate(() => {
        const a = document.activeElement;
        const after = getComputedStyle(a, '::after');
        const entry = a.closest('.project-row, .project-card').getBoundingClientRect();
        return { focusVisible: a.matches(':focus-visible'), style: after.outlineStyle, width: after.outlineWidth, position: after.position, ownOutline: getComputedStyle(a).outlineStyle, entryHeight: entry.height };
      });
      expect(ring.focusVisible).toBe(true);
      expect(ring.position, '초점 표시는 항목 전체를 덮는 가상 요소').toBe('absolute');
      expect(ring.style).toBe('solid');
      expect(ring.width).toBe('2px');
      expect(ring.ownOutline, '링크 글자 둘레의 윤곽선은 따로 그리지 않는다').toBe('none');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(new RegExp(`${detailPath('fx-pv-all')}$`));
    });
  }

  test('list: 초점 순서는 제목 → 독립 외부 링크(GitHub) → 다음 항목 제목이고 더미 텍스트는 초점을 받지 않는다', async ({ page, sites }) => {
    await open(page, sites, 'list');
    await tabTo(page, `a.project-destination[href="${detailPath('fx-pv-all')}"]`);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement.getAttribute('href'))).toBe('https://github.com/example-fixture/preview-all');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement.getAttribute('href')), '더미 데모 텍스트를 건너뛴다').toBe(detailPath('fx-pv-team'));
  });

  test('home: 제목 링크 사이에 다른 초점 정지가 없다', async ({ page, sites }) => {
    await open(page, sites, 'home');
    await tabTo(page, `a.project-destination[href="${detailPath('fx-pv-all')}"]`);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement.getAttribute('href'))).toBe(detailPath('fx-pv-team'));
  });
});

test.describe('독립 외부 링크와 더미 텍스트', () => {
  for (const width of WIDTHS) {
    test(`list ${width}px: GitHub 링크는 항목 링크 위에서 따로 열리고, 더미 데모는 링크가 아닌 일반 텍스트다`, async ({ page, sites }) => {
      await page.route('https://github.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>github fixture</title>' }));
      await open(page, sites, 'list', { width });
      const entry = entryOf(page, 'list', 'fx-pv-all');
      const gh = entry.locator('.project-links a');
      await expect(gh).toHaveCount(1);
      await expect(gh).toHaveAttribute('href', 'https://github.com/example-fixture/preview-all');
      await expect(gh).toHaveAttribute('rel', /noopener/);
      await expect(entry.locator('.project-links')).toContainText('(더미) 데모 링크');
      await expect(entry.locator('.project-links a', { hasText: '(더미)' }), '더미 값은 링크가 아니다').toHaveCount(0);
      const b = await box(gh);
      const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href'), [b.x + b.width / 2, b.y + b.height / 2]);
      expect(top, '링크 중앙은 GitHub 링크가 받는다(항목 링크가 가리지 않는다)').toBe('https://github.com/example-fixture/preview-all');
      await gh.click();
      await expect(page).toHaveURL('https://github.com/example-fixture/preview-all');
    });
  }

  test('list: 더미 텍스트 위를 눌러도 항목 링크로 이동하고 GitHub로 가지 않는다', async ({ page, sites }) => {
    await open(page, sites, 'list');
    const entry = entryOf(page, 'list', 'fx-pv-all');
    const dummy = entry.locator('.project-links').getByText('(더미) 데모 링크');
    const b = await box(dummy);
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expect(page).toHaveURL(new RegExp(`${detailPath('fx-pv-all')}$`));
  });

  test('home: 대표 프로젝트 행에는 외부 링크가 없고 제목 링크만 있다(원고 그대로)', async ({ page, sites }) => {
    await open(page, sites, 'home');
    await expect(page.locator('#featured a')).toHaveCount(IDS.length);
    await expect(page.locator('#featured .project-links')).toHaveCount(0);
  });
});

test.describe('미리보기 내용: 값이 있는 필드만, 없으면 패널 없음', () => {
  for (const surface of Object.keys(SURFACES)) {
    test(`${surface}: 전체 필드 — 썸네일·팀·기술 스택·LLM 주제만(기간·역할은 없다), 접근 가능한 이름이 있다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      const entry = entryOf(page, surface, 'fx-pv-all');
      await hoverTitle(page, entry);
      const panel = previewOf(entry);
      await expect(panel).toBeVisible();
      const p = projects.get('fx-pv-all');
      const rows = await panel.locator('dl > div').evaluateAll((divs) => divs.map((d) => [d.querySelector('dt').textContent.trim(), d.querySelector('dd').textContent.trim()]));
      expect(rows).toEqual([['팀', p.team], ['기술 스택', p.stack.join(', ')], ['LLM 주제', p.llm_topics.join(', ')]]);
      await expect(panel.locator('.preview-panel')).toHaveAttribute('role', 'group');
      await expect(panel.locator('.preview-panel')).toHaveAttribute('aria-label', `${expectedTitle(p)} 미리보기`);
      const img = panel.locator('figure img');
      await expect(img).toHaveAttribute('alt', p.thumbnail_alt);
      expect(await img.getAttribute('src'), '자산 경로에 baseurl').toBe(`${PREFIX.slice(0, -1)}${p.thumbnail}`);
      await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0), { message: '썸네일이 실제로 그려진다' }).toBe(true);
      await expect(panel).not.toContainText('기간');
      await expect(panel).not.toContainText('역할');
      await expect(visiblePanels(page)).toHaveCount(1);
    });

    test(`${surface}: 팀만 / 썸네일만 / 정보 없음 — 값이 있는 필드만 보이고 비면 패널 자체가 없다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      for (const [id, expected] of [['fx-pv-team', { rows: [['팀', projects.get('fx-pv-team').team]], figure: 0 }], ['fx-pv-thumb', { rows: [], figure: 1 }], ['fx-pv-none', null]]) {
        const entry = entryOf(page, surface, id);
        await hoverTitle(page, entry);
        if (expected === null) {
          await expect(entry.locator('template[data-project-preview], .project-preview'), '정보가 없으면 패널(과 원본)을 만들지 않는다').toHaveCount(0);
          await page.waitForTimeout(250);
          await expect(visiblePanels(page)).toHaveCount(0);
          continue;
        }
        const panel = previewOf(entry);
        await expect(panel).toBeVisible();
        const rows = await panel.locator('dl > div').evaluateAll((divs) => divs.map((d) => [d.querySelector('dt').textContent.trim(), d.querySelector('dd').textContent.trim()]));
        expect(rows, id).toEqual(expected.rows);
        await expect(panel.locator('figure'), id).toHaveCount(expected.figure);
        if (expected.rows.length === 0) await expect(panel.locator('dl'), '빈 목록을 그리지 않는다').toHaveCount(0);
      }
    });

    test(`${surface}: 항목 사이를 옮기면 패널은 한 번에 하나만 보인다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      await hoverTitle(page, entryOf(page, surface, 'fx-pv-all'));
      await expect(previewOf(entryOf(page, surface, 'fx-pv-all'))).toBeVisible();
      // 두 항목이 함께 보이므로 스크롤 없이 옮긴다(스크롤은 패널을 닫는다).
      const next = entryOf(page, surface, 'fx-pv-team');
      const t = await titlePoint(next);
      await page.mouse.move(t.x, t.y, { steps: 4 });
      await expect(previewOf(next)).toBeVisible();
      await expect(visiblePanels(page)).toHaveCount(1);
    });

    // R2-T053-F-002: stack·llm_topics 배열은 원소마다 앞뒤 공백을 지우고 빈 값을 빼 실제 값만 보인다. 합친 뒤 자르면 ","만 남아 패널이 생긴다.
    // 기대값은 fixture 원고(ASCII 공백만 사용: Ruby strip과 JS trim이 같게 다룬다)에서 손으로 적었다 — 빌드 결과를 다시 계산하지 않는다.
    test(`${surface}: 기술 스택·LLM 주제 배열의 빈 문자열·공백·null은 빼고 실제 값만 보이며, 아무 값도 없으면 패널과 원본이 없다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      const cases = [
        // 빈 값만, 다른 정보 없음 → 패널 없음(쉼표만 든 패널이 생기면 안 된다)
        { id: 'fx-pv-blank', none: true },
        // 썸네일·팀과 공존: 빈 stack·빈 배열 llm_topics는 행을 만들지 않는다
        { id: 'fx-pv-blank-mix', rows: [['팀', '(더미) 개발 1명']], figure: 1 },
        // 실제 값과 빈 원소 혼합: 항목별로 자르고, 사이에 쉼표만 남지 않는다. 특수문자는 글자 그대로(마크업이 되지 않는다)
        { id: 'fx-pv-mixed', rows: [['기술 스택', 'Spring Boot'], ['LLM 주제', 'RAG & <평가>, 인용 검증']], figure: 0, plain: true },
        // 값 하나씩, 앞뒤 공백 제거
        { id: 'fx-pv-single', rows: [['기술 스택', 'Python'], ['LLM 주제', '요약']], figure: 0 },
        // 목록이 아닌 문자열 하나(기존 허용 동작 유지)
        { id: 'fx-pv-scalar', rows: [['기술 스택', 'Python, Django']], figure: 0 },
      ];
      for (const c of cases) {
        const entry = entryOf(page, surface, c.id);
        await hoverTitle(page, entry);
        if (c.none) {
          await expect(entry.locator('template[data-project-preview], .project-preview'), `${c.id}: 정보가 없으면 패널(과 원본)을 만들지 않는다`).toHaveCount(0);
          await page.waitForTimeout(250);
          await expect(visiblePanels(page), c.id).toHaveCount(0);
          continue;
        }
        const panel = previewOf(entry);
        await expect(panel, c.id).toBeVisible();
        const rows = await panel.locator('dl > div').evaluateAll((divs) => divs.map((d) => [d.querySelector('dt').textContent.trim(), d.querySelector('dd').textContent]));
        expect(rows, `${c.id}: 값이 있는 행만, dd 글자는 앞뒤 공백·쉼표 찌꺼기 없이 그대로`).toEqual(c.rows);
        await expect(panel.locator('figure'), c.id).toHaveCount(c.figure);
        if (c.plain) expect(await panel.locator('dd *').count(), `${c.id}: 특수문자는 글자일 뿐 요소가 아니다`).toBe(0);
        for (const [, text] of rows) expect(text, `${c.id}: 쉼표로 시작·끝나거나 쉼표가 연속되지 않는다`).not.toMatch(/^\s*,|,\s*$|,\s*,/);
      }
    });
  }
});

test.describe('미리보기 위치: 진입점에서 14px, 창 끝과 12px 이상', () => {
  const near = async (a, b, message) => expect(Math.abs(a - b), `${message} (${a.toFixed(1)} vs ${b.toFixed(1)})`).toBeLessThanOrEqual(TOL);

  for (const surface of Object.keys(SURFACES)) {
    for (const width of WIDTHS) {
      test(`${surface} ${width}px: 기본은 오른쪽 아래, 오른쪽 끝에서는 왼쪽으로 바뀌고 어느 경우도 창 안에 있다`, async ({ page, sites }) => {
        await open(page, sites, surface, { width, height: 900 });
        const entry = entryOf(page, surface, 'fx-pv-team');
        await center(entry);
        const b = await box(entry);
        const panel = previewOf(entry);
        const panelBox = async () => box(panel);

        const { x: x1, y: y1 } = await titlePoint(entry);
        await enterAt(page, x1, y1);
        await expect(panel).toBeVisible();
        let p = await panelBox();
        if (x1 + GAP + p.width <= width - INSET) {
          await near(p.x, x1 + GAP, '오른쪽: 왼쪽 끝 = 진입 x + 14');
        } else {
          await near(p.x, Math.max(INSET, x1 - GAP - p.width), '오른쪽에 못 들어가면 왼쪽으로(최소 12px)');
        }
        await near(p.y, y1 + GAP, '아래: 위쪽 끝 = 진입 y + 14');
        expect(p.x).toBeGreaterThanOrEqual(INSET - TOL);
        expect(p.x + p.width).toBeLessThanOrEqual(width - INSET + TOL);

        // 항목의 오른쪽 끝(창 오른쪽 끝에 가장 가까운 점)에서는 오른쪽에 들어가지 않는다 → 왼쪽
        await page.mouse.move(2, 2);
        await expect(panel).toBeHidden();
        const x2 = b.x + b.width - 10; const y2 = y1;
        await enterAt(page, x2, y2);
        await expect(panel).toBeVisible();
        p = await panelBox();
        expect(x2 + GAP + p.width, '이 지점은 오른쪽에 들어가지 않는다').toBeGreaterThan(width - INSET);
        await near(p.x, Math.max(INSET, x2 - GAP - p.width), '왼쪽으로 바뀐다');
        expect(p.x).toBeGreaterThanOrEqual(INSET - TOL);
        expect(p.x + p.width).toBeLessThanOrEqual(width - INSET + TOL);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), '패널이 가로 넘침을 만들지 않는다').toBe(true);
      });
    }
  }

  for (const width of WIDTHS) {
    test(`list ${width}px: 아래쪽 끝에서는 위로 열리고(진입 y − 14), 창 안에 머문다`, async ({ page, sites }) => {
      const height = 520;
      await open(page, sites, 'list', { width, height });
      const entry = entryOf(page, 'list', 'fx-pv-all');
      await entry.evaluate((el, h) => { const r = el.getBoundingClientRect(); window.scrollBy(0, r.bottom - h + 24); }, height);
      const b = await box(entry);
      const x = b.x + 40; const y = Math.min(b.y + b.height - 8, height - 30);
      await enterAt(page, x, y);
      const panel = previewOf(entry);
      await expect(panel).toBeVisible();
      const p = await box(panel);
      expect(height - y - GAP - INSET, '아래에는 들어가지 않는다').toBeLessThan(p.height);
      await near(p.y + p.height, y - GAP, '위로 열림: 아래 끝 = 진입 y − 14');
      expect(p.y).toBeGreaterThanOrEqual(INSET - TOL);
    });
  }

  test('높이가 모자라면 높이를 제한하고 패널 안에서 스크롤해 끝까지 읽을 수 있으며 스크롤해도 닫히지 않는다', async ({ page, sites }) => {
    await open(page, sites, 'list', { width: 1280, height: 320 });
    const entry = entryOf(page, 'list', 'fx-pv-long');
    await center(entry, 'start');
    const t = await titlePoint(entry);
    await enterAt(page, t.x, t.y);
    const panel = previewOf(entry);
    await expect(panel).toBeVisible();
    const p = await box(panel);
    expect(p.y).toBeGreaterThanOrEqual(INSET - TOL);
    expect(p.y + p.height).toBeLessThanOrEqual(320 - INSET + TOL);
    const scroll = await panel.evaluate((el) => ({ scrollable: el.scrollHeight > el.clientHeight + 1, overflowY: getComputedStyle(el).overflowY }));
    expect(scroll.scrollable, '내용이 잘리지 않고 스크롤 가능').toBe(true);
    expect(scroll.overflowY).toBe('auto');
    await panel.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await page.waitForTimeout(250);
    await expect(panel, '패널 안 스크롤은 닫지 않는다').toBeVisible();
    await expect(panel.getByText('FixtureTech30', { exact: false })).toBeVisible();
    const atEnd = await panel.evaluate((el) => Math.abs(el.scrollTop + el.clientHeight - el.scrollHeight) <= 1);
    expect(atEnd).toBe(true);
  });
});

test.describe('미리보기 유지와 종료', () => {
  const nearEntryPoint = async (page, surface, id = 'fx-pv-all') => {
    const entry = entryOf(page, surface, id);
    const { x, y } = await hoverTitle(page, entry);
    await expect(previewOf(entry)).toBeVisible();
    return { entry, panel: previewOf(entry), x, y };
  };

  for (const surface of Object.keys(SURFACES)) {
    test(`${surface}: 패널로 포인터를 옮겨도 유지되고(읽을 수 있다), 영역과 패널을 모두 벗어나면 닫힌다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      const { panel } = await nearEntryPoint(page, surface);
      const p = await box(panel);
      await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2, { steps: 6 });
      await page.waitForTimeout(450);
      await expect(panel, '패널 위에 있는 동안 유지').toBeVisible();
      await page.mouse.move(2, 2, { steps: 4 });
      await expect(panel).toBeHidden();
    });

    test(`${surface}: 패널이 항목 밖에 열려도 항목과 패널 사이 틈에서 160ms 안에 패널로 들어가면 그대로 유지되고, 머무르면 닫힌다`, async ({ page, sites }) => {
      await open(page, sites, surface, { height: 1400 }); // 항목 아래에 패널이 들어갈 만큼 높은 창
      const entry = entryOf(page, surface, 'fx-pv-all');
      await center(entry);
      const b = await box(entry);
      const bottom = b.y + b.height;
      const x = b.x + 40; const y = bottom - 3;
      await freezeClock(page); // 유예 타이머(160ms)는 시험이 흘린 만큼만 간다. install만 하면 실제 시간도 흘러 포인터 이동과 경합한다
      const panel = previewOf(entry);
      const enterGapAndCheck = async () => {
        await enterAt(page, x, y);
        await expect(panel).toBeVisible();
        const p = await box(panel);
        expect(p.y, '패널은 항목 아래쪽 밖에서 시작한다').toBeGreaterThan(bottom);
        expect(p.x, '항목-패널 틈: 패널은 진입 x보다 오른쪽에서 시작한다').toBeGreaterThan(x + 6);
        return p;
      };
      // (1) 항목 밖 빈 띠(항목과 패널 어느 쪽도 아닌 곳)로 나가 100ms 지난 뒤 패널로 들어가면 한 번도 닫히지 않고 제자리다.
      let p = await enterGapAndCheck();
      await panel.evaluate((el) => { window.__hides = 0; new MutationObserver((records) => { for (const r of records) if (r.target.hidden) window.__hides += 1; }).observe(el, { attributes: true, attributeFilter: ['hidden'] }); });
      await page.mouse.move(x, bottom + 5);
      await page.clock.runFor(100);
      await expect(panel, '벗어난 직후(유예 안)에는 열려 있다').toBeVisible();
      await page.mouse.move(p.x + 30, p.y + 30);
      await page.clock.runFor(1000);
      await expect(panel, '패널 위에 있는 동안 유지').toBeVisible();
      expect(await page.evaluate(() => window.__hides), '건너가는 동안 닫히지 않는다').toBe(0);
      const after = await box(panel);
      expect(Math.abs(after.x - p.x) + Math.abs(after.y - p.y), '같은 자리에 머문다').toBeLessThanOrEqual(1);
      // (2) 틈에 머무르면 유예(160ms)가 지나 닫힌다.
      await page.mouse.move(2, 2);
      await page.clock.runFor(1000);
      await expect(panel).toBeHidden();
      p = await enterGapAndCheck();
      await page.mouse.move(x, bottom + 5);
      await page.clock.runFor(100);
      await expect(panel, '160ms 전에는 아직 열려 있다').toBeVisible();
      await page.clock.runFor(200);
      await expect(panel, '160ms가 지나면 닫힌다').toBeHidden();
    });

    test(`${surface}: 항목 밖으로 나가면(패널로 가지 않으면) 곧 닫힌다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      const { panel } = await nearEntryPoint(page, surface);
      await page.mouse.move(2, 2);
      await expect(panel).toBeHidden();
    });

    test(`${surface}: Esc로 닫히고, 같은 항목을 떠났다가 다시 들어오면 열린다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      const { panel, x, y } = await nearEntryPoint(page, surface);
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await page.mouse.move(x + 6, y + 4);
      await page.waitForTimeout(250);
      await expect(panel, 'Esc 뒤 같은 항목 안에서는 다시 열리지 않는다').toBeHidden();
      await page.mouse.move(2, 2);
      await enterAt(page, x, y);
      await expect(panel).toBeVisible();
    });

    test(`${surface}: Esc·스크롤·창 크기로 닫힌 뒤에는 같은 항목 안에서 어느 요소로 옮겨도 다시 열리지 않는다(항목을 떠났다가 와야 열린다)`, async ({ page, sites }) => {
      await open(page, sites, surface, { height: 1400 });
      const entry = entryOf(page, surface, 'fx-pv-all');
      await center(entry);
      const t = await titlePoint(entry);
      const b = await box(entry);
      // 같은 항목 안의 서로 다른 대상: 제목 덮개, (목록이면) 독립 외부 링크, 덮개 위 빈 여백
      const spots = [{ x: t.x + 30, y: t.y }, { x: b.x + b.width - 8, y: b.y + b.height - 8 }];
      if (surface === 'list') {
        const gh = await box(entry.locator('.project-links a'));
        spots.push({ x: gh.x + gh.width / 2, y: gh.y + gh.height / 2 });
      }
      for (const [name, close] of Object.entries(CLOSERS)) {
        await enterAt(page, t.x, t.y);
        await expect(previewOf(entry)).toBeVisible();
        await close(page);
        await expect(previewOf(entry), `${name}로 닫힘`).toBeHidden();
        for (const spot of spots) {
          await page.mouse.move(spot.x, spot.y, { steps: 3 });
          await page.waitForTimeout(120);
          await expect(previewOf(entry), `${name} 뒤 (${Math.round(spot.x)},${Math.round(spot.y)})로 옮겨도 닫힌 채`).toBeHidden();
        }
        await page.mouse.move(2, 2);
        await page.waitForTimeout(250); // 항목을 떠나면 닫힘 상태가 풀린다
        await page.setViewportSize({ width: 1280, height: 1400 });
        await center(entry);
        const again = await titlePoint(entry);
        await enterAt(page, again.x, again.y);
        await expect(previewOf(entry), `${name} 뒤 항목을 떠났다가 다시 들어오면 열린다`).toBeVisible();
        await page.mouse.move(2, 2);
        await expect(previewOf(entry)).toBeHidden();
      }
    });

    // R2-T053-F-001: 닫는 순간 포인터가 어디 있는지에 따라 달라진다. 항목 안(패널 포함)이면 떠나기 전까지 다시 열지 않고(위 시험),
    // 항목을 벗어나 패널로 가는 160ms 틈이나 항목 밖이면 항목에 처음 다시 들어올 때 바로 열려야 한다.
    for (const [name, close] of Object.entries(CLOSERS)) {
      test(`${surface}: 항목을 벗어나 패널로 가는 틈에서 ${name}로 닫아도 항목에 처음 다시 들어올 때 열린다`, async ({ page, sites }) => {
        await open(page, sites, surface, { height: 1000 });
        const entry = entryOf(page, surface, 'fx-pv-all');
        await center(entry);
        const b = await box(entry);
        const x = b.x + 40; const y = b.y + b.height - 3; const gapY = b.y + b.height + 5;
        expect(await outsideEveryEntry(page, x, gapY), '틈 지점은 어느 항목·패널에도 속하지 않는다').toBe(true);
        await freezeClock(page);
        const panel = previewOf(entry);
        await enterAt(page, x, y);
        await expect(panel).toBeVisible();
        await page.mouse.move(x, gapY);
        await page.clock.runFor(50);
        await expect(panel, '틈에 들어선 직후(유예 160ms 안)에는 아직 열려 있다').toBeVisible();
        await close(page);
        await expect(panel, `${name}로 닫힘`).toBeHidden();
        await page.waitForTimeout(150); // 스크롤·크기 변경 뒤 Chromium의 후속 이벤트가 지나가게
        const t = await titlePoint(entry);
        await page.mouse.move(t.x, t.y); // 틈에서 곧장 항목 안으로: 처음 다시 들어오는 것
        await expect(panel, `${name} 뒤 항목에 처음 다시 들어오면 열린다`).toBeVisible();
      });

      test(`${surface}: 패널 위(항목 상자 밖)에서 ${name}로 닫아도 항목에 처음 다시 들어올 때 열린다`, async ({ page, sites }) => {
        await open(page, sites, surface, { height: 1000 });
        const entry = entryOf(page, surface, 'fx-pv-all');
        const { y: ty } = await hoverTitle(page, entry);
        const panel = previewOf(entry);
        await expect(panel).toBeVisible();
        const b = await box(entry);
        const p = await box(panel);
        const px = p.x + p.width / 2; const py = p.y + p.height - 10;
        expect(py, '패널 아랫부분은 항목 상자보다 아래다').toBeGreaterThan(b.y + b.height + 2);
        expect(ty).toBeLessThan(py);
        await page.mouse.move(px, py, { steps: 6 });
        await page.waitForTimeout(300);
        await expect(panel, '패널 위에 있는 동안 유지').toBeVisible();
        await close(page);
        await expect(panel, `${name}로 닫힘`).toBeHidden();
        await page.waitForTimeout(150);
        const t = await titlePoint(entry);
        await page.mouse.move(t.x, t.y);
        await expect(panel, `${name} 뒤 항목에 처음 다시 들어오면 열린다`).toBeVisible();
      });
    }

    // R2-T053-F-003: 홈 첫 행의 섹션 제목('대표 프로젝트')은 항목(article)의 자손이지만 진입 영역이 아니다. 패널이 제목을 덮은 채
    // 닫혀도 억제하지 않아야 한다. 제목에서 프로젝트 제목으로 가는 길은 article 안이라 pointerleave가 없어, 억제하면 다시 열 방법이 없다.
    if (surface === 'home') {
      for (const [name, close] of Object.entries(CLOSERS)) {
        test(`home: 패널이 섹션 제목 '대표 프로젝트'를 덮은 채 ${name}로 닫은 뒤, 프로젝트 제목으로 옮기면 바로 다시 열린다`, async ({ page, sites }) => {
          await open(page, sites, 'home', { width: 1280, height: 600 });
          const entry = entryOf(page, 'home', 'fx-pv-all');
          // 첫 행의 제목을 창 아래쪽에 두어 패널이 위(섹션 제목 쪽)로 열리게 한다.
          await entry.locator('a.project-destination').evaluate((link) => new Promise((resolve) => {
            window.scrollBy(0, link.getBoundingClientRect().bottom - window.innerHeight + 60);
            requestAnimationFrame(() => requestAnimationFrame(resolve));
          }));
          await page.waitForTimeout(150);
          await entry.evaluate((el) => { window.__leaves = 0; el.addEventListener('pointerleave', () => { window.__leaves += 1; }); });
          const start = await titlePoint(entry);
          await enterAt(page, start.x, start.y);
          const panel = previewOf(entry);
          await expect(panel).toBeVisible();
          const p = await box(panel);
          expect(Math.abs(p.y + p.height - (start.y - GAP)), '패널은 위로 열린다').toBeLessThanOrEqual(TOL);
          const h = await box(page.locator('#featured-title'));
          const top = Math.max(h.y, p.y); const bottom = Math.min(h.y + h.height, p.y + p.height);
          expect(bottom - top, '패널과 섹션 제목이 겹친다').toBeGreaterThan(8);
          const spot = { x: p.x + 20, y: (top + bottom) / 2 };
          const under = () => page.evaluate(([x, y]) => {
            const el = document.elementFromPoint(x, y);
            return { panel: !!el?.closest('.project-preview'), heading: !!el?.closest('#featured-title') };
          }, [spot.x, spot.y]);
          await page.mouse.move(spot.x, spot.y, { steps: 6 });
          await page.waitForTimeout(250);
          await expect(panel, '패널 위에 있는 동안 유지').toBeVisible();
          expect(await under(), '닫기 전: 포인터는 패널 위다').toEqual({ panel: true, heading: false });
          await close(page);
          await expect(panel, `${name}로 닫힘`).toBeHidden();
          await page.waitForTimeout(150);
          expect(await under(), '닫은 뒤: 같은 자리 아래는 섹션 제목이다').toEqual({ panel: false, heading: true });
          await page.mouse.move(spot.x + 4, spot.y);
          await page.waitForTimeout(250);
          await expect(panel, '섹션 제목 위에서는 열지 않는다').toBeHidden();
          const t = await titlePoint(entry);
          await page.mouse.move(t.x, t.y);
          await expect(panel, `${name} 뒤 프로젝트 제목으로 옮기면 바로 열린다`).toBeVisible();
          expect(await page.evaluate(() => window.__leaves), '그동안 항목을 벗어난 적이 없다').toBe(0);
        });
      }

      // B005-R1-F-001: 섹션 제목은 첫 article의 자손이라 제목으로 나가면 article의 pointerleave가 없다. 그래도 진입 영역을 벗어난 것이다.
      /** 홈 첫 행을 가운데 두고, 프로젝트 제목 위의 점과 같은 x의 섹션 제목 위의 점을 돌려준다. */
      const leadRow = async (page, sites) => {
        await open(page, sites, 'home');
        const entry = entryOf(page, 'home', 'fx-pv-all');
        await center(entry);
        await entry.evaluate((el) => { window.__leaves = 0; el.addEventListener('pointerleave', () => { window.__leaves += 1; }); });
        const title = await titlePoint(entry);
        const h = await box(page.locator('#featured-title'));
        return { entry, panel: previewOf(entry), title, head: { x: title.x, y: h.y + h.height / 2 } };
      };
      const onHeading = (page, p) => page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('#featured-title'), [p.x, p.y]);
      const leaves = (page) => page.evaluate(() => window.__leaves);

      for (const [name, close] of Object.entries(CLOSERS)) {
        test(`home: 항목 위에서 ${name}로 닫은 뒤 섹션 제목으로 나갔다가 돌아오면 다시 열린다`, async ({ page, sites }) => {
          const { entry, panel, title, head } = await leadRow(page, sites);
          await enterAt(page, title.x, title.y);
          await expect(panel).toBeVisible();
          await close(page);
          await expect(panel, `${name}로 닫힘`).toBeHidden();
          await page.waitForTimeout(150);
          await page.mouse.move(title.x + 6, title.y, { steps: 2 });
          await page.waitForTimeout(150);
          await expect(panel, '항목 안에 머무는 동안은 닫힌 채다').toBeHidden();
          await page.mouse.move(head.x, head.y, { steps: 4 });
          await page.waitForTimeout(150);
          expect(await onHeading(page, head), '포인터는 섹션 제목 위다').toBe(true);
          await expect(panel, '섹션 제목 위에서는 열지 않는다').toBeHidden();
          const again = await titlePoint(entry);
          await page.mouse.move(again.x, again.y, { steps: 4 });
          await expect(panel, '섹션 제목에서 프로젝트 제목으로 돌아오면 열린다').toBeVisible();
          // 다시 섹션 제목을 거쳐, 이번에는 제목 링크가 아닌 항목 본문(요약)으로 들어간다.
          // 창 크기 닫기는 폭을 1279로 바꾼다. 같은 값으로 다시 부르면 resize가 오지 않으므로 먼저 되돌려 둔다(패널이 열려 있어 이때 닫힌다).
          if (name === 'resize') await page.setViewportSize({ width: 1280, height: page.viewportSize().height });
          else await close(page);
          await expect(panel).toBeHidden();
          await page.waitForTimeout(150);
          await page.mouse.move(head.x, head.y, { steps: 4 });
          const s = await box(entry.locator('.print-lead > p').last());
          await page.mouse.move(s.x + 40, s.y + s.height / 2);
          await expect(panel, '섹션 제목에서 항목 본문으로 돌아와도 열린다').toBeVisible();
          expect(await leaves(page), '그동안 article을 벗어난 적이 없다').toBe(0);
        });
      }

      test('home: 열린 패널에서 섹션 제목으로 나가면 160ms 뒤 닫히고, 유예 안에 돌아오면 유지된다', async ({ page, sites }) => {
        const { panel, title, head } = await leadRow(page, sites);
        await freezeClock(page);
        await enterAt(page, title.x, title.y);
        await expect(panel).toBeVisible();
        await page.mouse.move(head.x, head.y);
        expect(await onHeading(page, head)).toBe(true);
        await page.clock.runFor(100);
        await expect(panel, '160ms 전에는 열려 있다').toBeVisible();
        await page.clock.runFor(100);
        await expect(panel, '160ms가 지나면 닫힌다').toBeHidden();
        await page.mouse.move(title.x, title.y);
        await expect(panel, '항목에 다시 들어오면 열린다').toBeVisible();
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(100);
        await page.mouse.move(title.x, title.y);
        await page.clock.runFor(1000);
        await expect(panel, '유예 안에 돌아오면 닫히지 않는다').toBeVisible();
        expect(await leaves(page), '그동안 article을 벗어난 적이 없다').toBe(0);
      });

      // 제목 위에서는 pointerover가 다시 오지 않으므로, 닫는 쪽이 제목을 진입 영역으로 세면 억제가 남는다.
      for (const [name, close] of Object.entries(CLOSERS)) {
        test(`home: 섹션 제목으로 나간 뒤 유예 안에 ${name}로 닫아도, 프로젝트 제목으로 돌아오면 열린다`, async ({ page, sites }) => {
          const { panel, title, head } = await leadRow(page, sites);
          await freezeClock(page);
          await enterAt(page, title.x, title.y);
          await expect(panel).toBeVisible();
          await page.mouse.move(head.x, head.y);
          await page.clock.runFor(50);
          await expect(panel, '유예 160ms 안에는 열려 있다').toBeVisible();
          await close(page);
          await expect(panel, `${name}로 닫힘`).toBeHidden();
          await page.waitForTimeout(150);
          expect(await onHeading(page, head), '닫을 때 포인터는 섹션 제목 위다').toBe(true);
          await page.mouse.move(title.x, title.y);
          await expect(panel, '프로젝트 제목으로 돌아오면 열린다').toBeVisible();
          expect(await leaves(page)).toBe(0);
        });
      }

      test('home: 섹션 제목을 거쳐 항목 밖으로 나갔다가 유예 안에 돌아오면, 앞선 종료 타이머가 남아 닫지 않는다', async ({ page, sites }) => {
        const { entry, panel, title, head } = await leadRow(page, sites);
        const b = await box(entry);
        const above = { x: head.x, y: b.y - 8 };
        expect(await outsideEveryEntry(page, above.x, above.y), '첫 행 위쪽은 어느 항목·패널에도 속하지 않는다').toBe(true);
        await freezeClock(page);
        await enterAt(page, title.x, title.y);
        await expect(panel).toBeVisible();
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(50);
        await page.mouse.move(above.x, above.y);
        await page.clock.runFor(50);
        expect(await leaves(page), 'article을 벗어났다').toBe(1);
        await page.mouse.move(title.x, title.y);
        await page.clock.runFor(1000);
        await expect(panel, '항목 안에 있는 동안 열려 있다').toBeVisible();
      });

      test('home: 섹션 제목을 덮은 패널과 제목 사이를 오갈 때, 패널로 건너가면 유지되고 제목에 머물면 닫힌다', async ({ page, sites }) => {
        await open(page, sites, 'home', { width: 1280, height: 600 });
        const entry = entryOf(page, 'home', 'fx-pv-all');
        await entry.locator('a.project-destination').evaluate((link) => new Promise((resolve) => {
          window.scrollBy(0, link.getBoundingClientRect().bottom - window.innerHeight + 60);
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        }));
        await page.waitForTimeout(150);
        const title = await titlePoint(entry);
        const h = await box(page.locator('#featured-title'));
        await freezeClock(page);
        const panel = previewOf(entry);
        await enterAt(page, title.x, title.y);
        await expect(panel).toBeVisible();
        const p = await box(panel);
        const inPanel = { x: p.x + 20, y: h.y + h.height / 2 }; // 패널이 덮은 제목 자리
        const bare = { x: h.x + 4, y: inPanel.y }; // 패널에 덮이지 않은 제목 자리
        expect(bare.x).toBeLessThan(p.x - 2);
        expect(await onHeading(page, bare), '덮이지 않은 자리는 섹션 제목이다').toBe(true);
        expect(await onHeading(page, inPanel), '덮인 자리는 패널이다').toBe(false);
        await page.mouse.move(bare.x, bare.y);
        await page.clock.runFor(100);
        await page.mouse.move(inPanel.x, inPanel.y);
        await page.clock.runFor(1000);
        await expect(panel, '제목을 거쳐 160ms 안에 패널로 들어가면 유지').toBeVisible();
        await page.mouse.move(bare.x, bare.y);
        await page.clock.runFor(100);
        await expect(panel, '160ms 전에는 열려 있다').toBeVisible();
        await page.clock.runFor(100);
        await expect(panel, '패널에서 섹션 제목으로 나가 머물면 닫힌다').toBeHidden();
        await page.mouse.move(title.x, title.y);
        await expect(panel, '프로젝트 제목으로 돌아오면 다시 열린다').toBeVisible();
      });

      // B007-R1-F-001: 섹션 제목과 항목 밖을 이어서 옮겨 다녀도 종료 시점은 처음 벗어난 때부터 160ms다.
      // 진입 영역(항목·패널)에 실제로 다시 들어올 때만 취소하고, 그 뒤에 다시 벗어나면 새로 160ms를 센다.
      /** leadRow에서 시계를 세우고 제목 위에서 패널을 연다. above는 첫 행 위쪽의 어느 항목·패널에도 속하지 않는 점이다. */
      const openLead = async (page, sites) => {
        const row = await leadRow(page, sites);
        const b = await box(row.entry);
        const above = { x: row.head.x, y: b.y - 8 };
        expect(await outsideEveryEntry(page, above.x, above.y), '첫 행 위쪽은 어느 항목·패널에도 속하지 않는다').toBe(true);
        await freezeClock(page);
        await enterAt(page, row.title.x, row.title.y);
        await expect(row.panel).toBeVisible();
        return { ...row, above };
      };
      /** 처음 벗어난 뒤 elapsed ms를 이미 흘렸을 때: 159ms에는 열려 있고 160ms에 닫힌다. */
      const closesAt160 = async (page, panel, elapsed) => {
        await page.clock.runFor(159 - elapsed);
        await expect(panel, '처음 벗어난 뒤 159ms에는 열려 있다').toBeVisible();
        await page.clock.runFor(1);
        await expect(panel, '처음 벗어난 뒤 160ms에 닫힌다').toBeHidden();
      };
      const intoPanel = async (page, panel) => {
        const p = await box(panel);
        await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
      };

      for (const from of ['제목 링크에서 연 직후', '패널에 머문 뒤']) {
        test(`home: ${from} 섹션 제목을 거쳐 항목 밖으로 나가도 처음 벗어난 때부터 160ms에 닫힌다`, async ({ page, sites }) => {
          const { panel, head, above } = await openLead(page, sites);
          if (from === '패널에 머문 뒤') {
            await intoPanel(page, panel);
            await page.clock.runFor(500);
            await expect(panel).toBeVisible();
          }
          await page.mouse.move(head.x, head.y);
          await page.clock.runFor(100);
          await page.mouse.move(above.x, above.y);
          expect(await leaves(page), 'article을 벗어났다').toBe(1);
          await closesAt160(page, panel, 100);
        });
      }

      test('home: 항목 밖에서 섹션 제목 위로 돌아오는 것은 재진입이 아니어서 처음 벗어난 때부터 160ms에 닫힌다', async ({ page, sites }) => {
        const { panel, head, above } = await openLead(page, sites);
        await page.mouse.move(above.x, above.y);
        await page.clock.runFor(100);
        await page.mouse.move(head.x, head.y);
        expect(await onHeading(page, head), '포인터는 섹션 제목 위다').toBe(true);
        await closesAt160(page, panel, 100);
      });

      test('home: 섹션 제목에서 유예 안에 프로젝트 제목으로 다시 들어오면 취소하고, 다시 벗어나면 그때부터 160ms를 센다', async ({ page, sites }) => {
        const { panel, title, head, above } = await openLead(page, sites);
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(100);
        await page.mouse.move(title.x, title.y);
        await page.clock.runFor(1000);
        await expect(panel, '다시 들어왔으므로 닫지 않는다').toBeVisible();
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(100);
        await page.mouse.move(above.x, above.y);
        await closesAt160(page, panel, 100);
      });

      test('home: 섹션 제목을 거쳐 항목 밖에 있다가 유예 안에 패널로 들어가면 유지되고, 다시 벗어나면 그때부터 160ms를 센다', async ({ page, sites }) => {
        const { panel, head, above } = await openLead(page, sites);
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(100);
        await page.mouse.move(above.x, above.y);
        await page.clock.runFor(30);
        await intoPanel(page, panel);
        await page.clock.runFor(1000);
        await expect(panel, '패널에 들어왔으므로 닫지 않는다').toBeVisible();
        await page.mouse.move(above.x, above.y);
        await closesAt160(page, panel, 0);
      });

      test('home: 섹션 제목을 거쳐 항목 밖에 있다가 다른 프로젝트로 옮기면 바로 바뀌고, 앞선 종료 시점이 새 패널을 닫지 않는다', async ({ page, sites }) => {
        const { panel, head, above } = await openLead(page, sites);
        const other = entryOf(page, 'home', 'fx-pv-team');
        const t = await titlePoint(other);
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(100);
        await page.mouse.move(above.x, above.y);
        await page.clock.runFor(30);
        await page.mouse.move(t.x, t.y);
        await expect(previewOf(other)).toBeVisible();
        await expect(panel).toBeHidden();
        await page.clock.runFor(1000);
        await expect(previewOf(other), '앞선 항목의 종료 시점은 사라졌다').toBeVisible();
        await expect(visiblePanels(page)).toHaveCount(1);
        await page.mouse.move(above.x, above.y);
        await closesAt160(page, previewOf(other), 0);
      });

      for (const [name, close] of Object.entries(CLOSERS)) {
        test(`home: 섹션 제목을 거쳐 항목 밖에 있는 유예 중에 ${name}로 닫아도 돌아오면 열리고 다음 이탈은 160ms다`, async ({ page, sites }) => {
          const { entry, panel, head, above } = await openLead(page, sites);
          await page.mouse.move(head.x, head.y);
          await page.clock.runFor(50);
          await page.mouse.move(above.x, above.y);
          await page.clock.runFor(50);
          await expect(panel, '유예 160ms 안에는 열려 있다').toBeVisible();
          await close(page);
          await expect(panel, `${name}로 닫힘`).toBeHidden();
          await page.waitForTimeout(150);
          const again = await titlePoint(entry); // scroll로 닫으면 2px 움직였다
          await page.mouse.move(again.x, again.y);
          await expect(panel, '프로젝트 제목으로 돌아오면 열린다').toBeVisible();
          await page.mouse.move(above.x, above.y);
          await closesAt160(page, panel, 0);
        });
      }

      // B009-R1-F-002: 첫 이탈 → 유예 안 재진입 → 그 뒤 500ms까지 한 번도 숨지 않는다. 같은 task 안의 숨김→재표시도 놓치지 않도록
      // 콜백 시점의 hidden이 아니라 '보임→숨김 전이'(oldValue 없음)를 센다. 다음 이탈은 그때부터 새로 160ms다.
      const RETURNS = {
        '섹션 제목 → 프로젝트 제목 링크': async (page, { head, title }) => {
          await page.mouse.move(head.x, head.y);
          await page.clock.runFor(60);
          await page.mouse.move(title.x, title.y);
        },
        '항목 밖 → 패널': async (page, { panel, above }) => {
          await page.mouse.move(above.x, above.y);
          await page.clock.runFor(60);
          await intoPanel(page, panel);
        },
      };
      for (const [name, leaveAndReturn] of Object.entries(RETURNS)) {
        test(`home: ${name}로 유예 안에 돌아오면 첫 이탈부터 재진입 뒤 500ms까지 숨지 않고, 다음 이탈은 새로 160ms다`, async ({ page, sites }) => {
          const row = await openLead(page, sites);
          const { panel, above } = row;
          await panel.evaluate((el) => {
            window.__hidden = 0;
            new MutationObserver((records) => { window.__hidden += records.filter((r) => r.oldValue === null).length; })
              .observe(el, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
          });
          const hidden = () => page.evaluate(() => window.__hidden);
          await leaveAndReturn(page, row);
          await page.clock.runFor(500);
          await expect(panel, '재진입 뒤 500ms에도 열려 있다').toBeVisible();
          expect(await hidden(), '첫 이탈부터 재진입+500ms까지 숨김 0건').toBe(0);
          await page.mouse.move(above.x, above.y);
          await closesAt160(page, panel, 0);
          expect(await hidden(), '다음 이탈에서 한 번 숨는다').toBe(1);
        });
      }

      // B009-R1-F-001: 입력 전달이 늦어 리스너가 이탈 이벤트보다 60ms 늦게 실행돼도, 종료는 이탈 이벤트 시각 기준 150~200ms 안에 일어난다.
      test('home: 첫 이탈 이벤트가 60ms 늦게 전달돼도 이탈 시각 기준 150~200ms 안에 닫힌다', async ({ page, sites }) => {
        const { panel, head } = await openLead(page, sites);
        await page.evaluate(() => {
          const desc = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
          window.__realTimeStamp = desc.get;
          Object.defineProperty(Event.prototype, 'timeStamp', {
            configurable: true,
            get() { return this.type.startsWith('pointer') ? window.__realTimeStamp.call(this) - 60 : window.__realTimeStamp.call(this); },
          });
        });
        await page.mouse.move(head.x, head.y); // 첫 이탈(섹션 제목): 리스너 실행 시각보다 이벤트 시각이 60ms 이르다
        await page.clock.runFor(89);
        await expect(panel, '이탈 이벤트 시각 기준 150ms 전에는 열려 있다').toBeVisible();
        await page.clock.runFor(51);
        await expect(panel, '이탈 이벤트 시각 기준 200ms 안에 닫힌다').toBeHidden();
      });

      // B009-R1-F-001: 닫으려는 순간 대기 중인 포인터 입력이 있으면 한 프레임 양보해 재진입이 먼저 처리되게 한다.
      test('home: 닫을 시점에 대기 중인 포인터 입력이 있으면 양보하고, 재진입이 먼저 처리되면 숨지 않는다', async ({ page, sites }) => {
        const { panel, title, head, above } = await openLead(page, sites);
        await panel.evaluate((el) => {
          window.__hidden = 0;
          new MutationObserver((records) => { window.__hidden += records.filter((r) => r.oldValue === null).length; })
            .observe(el, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
        });
        await page.evaluate(() => {
          window.__realPending = navigator.scheduling.isInputPending.bind(navigator.scheduling);
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => true });
        });
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(160);
        await expect(panel, '대기 입력이 있으면 바로 숨지 않는다').toBeVisible();
        await page.mouse.move(title.x, title.y);
        await page.evaluate(() => { Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: window.__realPending }); });
        await page.clock.runFor(1000);
        await expect(panel, '재진입이 먼저 처리됐으므로 계속 열려 있다').toBeVisible();
        expect(await page.evaluate(() => window.__hidden), '첫 이탈부터 숨김 0건').toBe(0);
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(100);
        await page.mouse.move(above.x, above.y);
        await closesAt160(page, panel, 100);
      });

      test('home: 대기 입력이 있어도 재진입이 없으면 다음 확인에 닫힌다', async ({ page, sites }) => {
        const { panel, head } = await openLead(page, sites);
        await page.evaluate(() => {
          let first = true;
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => { const v = first; first = false; return v; } });
        });
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(160);
        await expect(panel, '대기 입력이 있으면 바로 숨지 않는다').toBeVisible();
        await page.clock.runFor(16);
        await expect(panel, '대기 입력이 없으면 다음 확인에 닫힌다').toBeHidden();
      });

      // 마우스를 계속 움직이면 대기 입력이 끊이지 않는다. 양보에 상한이 없으면 패널이 움직임을 멈출 때까지 남는다.
      test('home: 포인터 입력이 계속 대기 중이어도 이탈 뒤 200ms에는 닫히고, 다시 열면 새로 센다', async ({ page, sites }) => {
        const { panel, title, head } = await openLead(page, sites);
        await page.evaluate(() => { Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => true }); });
        for (const round of ['첫 이탈', '다음 이탈']) {
          await page.mouse.move(head.x, head.y);
          await page.clock.runFor(199);
          await expect(panel, `${round}: 199ms까지는 대기 입력에 양보한다`).toBeVisible();
          await page.clock.runFor(1);
          await expect(panel, `${round}: 200ms에는 입력이 남아 있어도 닫는다`).toBeHidden();
          await page.mouse.move(title.x, title.y);
          await expect(panel).toBeVisible();
        }
      });

      // BATCH-030: 종료 양보가 rAF 프레임에 묶이면 headed/장시간 frame pacing에서 commit이 커진다. 프레임이 멈춰도 task로 닫혀야 한다.
      test('home: rAF가 멈춘 환경에서도 60ms 늦게 전달된 첫 이탈은 이탈 시각 기준 150~200ms 안에 닫힌다', async ({ page, sites }) => {
        const { panel, head } = await openLead(page, sites);
        await page.evaluate(() => {
          window.requestAnimationFrame = () => 0; // 프레임 콜백이 영영 오지 않는 상황
          const desc = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
          window.__realTimeStamp = desc.get;
          Object.defineProperty(Event.prototype, 'timeStamp', {
            configurable: true,
            get() { return this.type.startsWith('pointer') ? window.__realTimeStamp.call(this) - 60 : window.__realTimeStamp.call(this); },
          });
        });
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(89);
        await expect(panel, '이탈 이벤트 시각 기준 150ms 전에는 열려 있다').toBeVisible();
        await page.clock.runFor(51);
        await expect(panel, '프레임이 멈춰도 이탈 이벤트 시각 기준 200ms 안에 닫힌다').toBeHidden();
      });

      test('home: rAF가 멈춘 환경에서도 대기 입력은 task로 다시 확인해 처리한다', async ({ page, sites }) => {
        const { panel, head } = await openLead(page, sites);
        await page.evaluate(() => {
          window.requestAnimationFrame = () => 0;
          let checks = 0;
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => ++checks <= 2 });
          const desc = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
          window.__realTimeStamp = desc.get;
          Object.defineProperty(Event.prototype, 'timeStamp', {
            configurable: true,
            get() { return this.type.startsWith('pointer') ? window.__realTimeStamp.call(this) - 60 : window.__realTimeStamp.call(this); },
          });
        });
        await page.mouse.move(head.x, head.y);
        await page.clock.runFor(89);
        await expect(panel, '이탈 이벤트 시각 기준 150ms 전에는 열려 있다').toBeVisible();
        await page.clock.runFor(51);
        await expect(panel, '대기 입력이 풀리면 프레임 없이 닫힌다').toBeHidden();
      });

      // BATCH-036 F: 첫 이탈의 절대 종료 시각을 이벤트 시각에 고정하고 세대 토큰으로 이전 콜백을 버린다.
      test('home: 한 프레임 이하 지연으로 전달된 이탈도 이벤트 시각 기준 160ms에 닫힌다', async ({ page, sites }) => {
        const { panel, head } = await openLead(page, sites);
        await page.evaluate(() => {
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => false });
          const desc = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
          window.__realTimeStamp = desc.get;
          Object.defineProperty(Event.prototype, 'timeStamp', {
            configurable: true,
            get() { return this.type.startsWith('pointer') ? window.__realTimeStamp.call(this) - 15 : window.__realTimeStamp.call(this); },
          });
        });
        await page.mouse.move(head.x, head.y); // lag 15ms: 한 프레임 이하지만 이탈 이벤트 시각은 지금보다 15ms 이르다
        await page.clock.runFor(144);
        await expect(panel, '이탈 이벤트 시각 기준 160ms 전에는 열려 있다').toBeVisible();
        await page.clock.runFor(1);
        await expect(panel, '이탈 이벤트 시각 기준 160ms에 닫힌다').toBeHidden();
      });

      test('home: 예약 시각을 한참 넘겨 실행된 종료 콜백은 추가 양보 없이 바로 닫는다', async ({ page, sites }) => {
        const { panel, head } = await openLead(page, sites);
        await page.evaluate(() => {
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => false });
          const desc = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
          window.__realTimeStamp = desc.get;
          Object.defineProperty(Event.prototype, 'timeStamp', {
            configurable: true,
            get() { return this.type.startsWith('pointer') ? window.__realTimeStamp.call(this) - 60 : window.__realTimeStamp.call(this); },
          });
        });
        await page.mouse.move(head.x, head.y); // lag 60ms → 종료 시각 = 이벤트 시각 + 152 = 지금 + 92ms
        await page.clock.runFor(91);
        await expect(panel, '종료 시각 전에는 열려 있다').toBeVisible();
        await page.clock.fastForward(200); // 타이머가 예약 시각보다 199ms 늦게 실행된 상황
        await expect(panel, '이미 종료 시각을 넘겼고 대기 입력이 없으면 추가 양보 없이 닫힌다').toBeHidden();
      });

      test('home: 예약보다 일찍 실행된 종료 콜백은 절대 종료 시각까지 다시 예약한다', async ({ page, sites }) => {
        const { panel, head } = await openLead(page, sites);
        await page.evaluate(() => {
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => false });
          window.__cap = [];
          const real = window.setTimeout;
          window.setTimeout = function (fn, delay, ...args) {
            if (typeof fn === 'function' && new Error().stack.includes('project-preview.js')) window.__cap.push({ fn, delay });
            return real.call(window, fn, delay, ...args);
          };
        });
        await page.mouse.move(head.x, head.y);
        await expect.poll(() => page.evaluate(() => window.__cap.length)).toBeGreaterThan(0);
        await page.evaluate(() => { window.__cap[0].fn(); }); // 예약 시각(160ms)보다 일찍 콜백이 실행된 상황
        await expect(panel, '절대 종료 시각 전에는 닫지 않는다').toBeVisible();
        await page.clock.runFor(159);
        await expect(panel, '절대 종료 시각 160ms 전에는 열려 있다').toBeVisible();
        await page.clock.runFor(1);
        await expect(panel, '절대 종료 시각 160ms에 닫힌다').toBeHidden();
      });

      test('home: 취소된 이전 종료 예약 콜백이 늦게 실행돼도 새 이탈의 종료 시각을 앞당기지 않는다', async ({ page, sites }) => {
        const { panel, title, head } = await openLead(page, sites);
        await page.evaluate(() => {
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => false });
          window.__cap = [];
          const real = window.setTimeout;
          window.setTimeout = function (fn, delay, ...args) {
            if (typeof fn === 'function' && new Error().stack.includes('project-preview.js')) window.__cap.push({ fn, delay });
            return real.call(window, fn, delay, ...args);
          };
        });
        await page.mouse.move(head.x, head.y); // 첫 이탈: 종료 예약 캡처
        await expect.poll(() => page.evaluate(() => window.__cap.length)).toBeGreaterThan(0);
        await page.mouse.move(title.x, title.y); // 유예 안 재진입: open()이 예약 취소
        await expect(panel).toBeVisible();
        await page.mouse.move(head.x, head.y); // 새 이탈: 새 종료 예약
        await page.evaluate(() => { window.__cap[0].fn(); }); // 취소됐지만 이미 큐에 들어가 있던 이전 콜백이 실행된 상황
        await expect(panel, '이전 세대 콜백은 새 종료 예약을 앞당기거나 닫지 않는다').toBeVisible();
        await page.clock.runFor(159);
        await expect(panel, '새 이탈의 160ms 전에는 열려 있다').toBeVisible();
        await page.clock.runFor(1);
        await expect(panel, '새 이탈의 160ms에 닫힌다').toBeHidden();
      });

      // BATCH-038 G: 종료 시각을 넘겨 전달된 이탈은 동기로 닫지 않고 다음 task로 미뤄, 큐에 있던 재진입을 먼저 처리한다.
      test('home: 종료 시각을 넘겨 전달된 이탈은 동기로 닫지 않고 재진입이 먼저 처리되면 유지한다', async ({ page, sites }) => {
        const { panel, title, head } = await openLead(page, sites);
        await page.evaluate(() => {
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => false });
          const desc = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
          window.__realTimeStamp = desc.get;
          Object.defineProperty(Event.prototype, 'timeStamp', {
            configurable: true,
            get() { return this.type.startsWith('pointer') ? window.__realTimeStamp.call(this) - 200 : window.__realTimeStamp.call(this); },
          });
        });
        await panel.evaluate((el) => {
          window.__hides = 0;
          new MutationObserver((records) => { for (const r of records) if (r.oldValue === null) window.__hides += 1; })
            .observe(el, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
        });
        await page.mouse.move(head.x, head.y); // lag 약 200ms: 종료 시각을 이미 넘긴 이탈
        await expect(panel, '같은 동기 처리에서는 아직 닫지 않는다').toBeVisible();
        await page.mouse.move(title.x, title.y); // 다음 task 전에 들어온 재진입
        await page.clock.runFor(1000);
        await expect(panel, '재진입이 먼저 처리되면 유지한다').toBeVisible();
        expect(await page.evaluate(() => window.__hides), '닫혔다가 다시 열리지 않는다').toBe(0);
      });

      test('home: 종료 시각을 넘겨 전달된 이탈은 재진입이 없으면 다음 task에 닫는다', async ({ page, sites }) => {
        const { panel, head } = await openLead(page, sites);
        await page.evaluate(() => {
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => false });
          const desc = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
          window.__realTimeStamp = desc.get;
          Object.defineProperty(Event.prototype, 'timeStamp', {
            configurable: true,
            get() { return this.type.startsWith('pointer') ? window.__realTimeStamp.call(this) - 200 : window.__realTimeStamp.call(this); },
          });
        });
        await page.mouse.move(head.x, head.y);
        await expect(panel, '동기 처리에서는 아직 닫지 않는다').toBeVisible();
        await page.clock.runFor(1);
        await expect(panel, '다음 task에서 닫는다').toBeHidden();
      });

      test('home: 이탈 뒤 늦게 처리된 포인터 이동이 패널 안이면 종료 직전 재진입으로 유지한다', async ({ page, sites }) => {
        const { panel, head } = await openLead(page, sites);
        await page.evaluate(() => {
          Object.defineProperty(navigator.scheduling, 'isInputPending', { configurable: true, value: () => false });
          const desc = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
          window.__realTimeStamp = desc.get;
          window.__stampOffset = 200;
          Object.defineProperty(Event.prototype, 'timeStamp', {
            configurable: true,
            get() { return this.type.startsWith('pointer') ? window.__realTimeStamp.call(this) - window.__stampOffset : window.__realTimeStamp.call(this); },
          });
        });
        const p = await box(panel);
        await page.mouse.move(head.x, head.y); // 종료 시각을 넘긴 이탈: 다음 task로 미뤄진다
        await page.evaluate(([x, y]) => {
          window.__stampOffset = 50; // 이탈 이벤트보다 뒤에 처리된 이동임을 시각으로도 구분
          document.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true, clientX: x, clientY: y }));
        }, [p.x + p.width / 2, p.y + p.height / 2]); // pointerover 없이 이동 이벤트만 늦게 처리된 상황
        await page.clock.runFor(1);
        await expect(panel, '종료 직전 포인터가 패널 안이면 재진입으로 유지한다').toBeVisible();
        await page.mouse.move(2, 2);
        await page.clock.runFor(1000);
        await expect(panel, '그 뒤 실제로 벗어나면 다시 닫힌다').toBeHidden();
      });
    }

    // 항목 위에서 닫은 경우: 패널이 사라져도 포인터는 항목 위에 있다. 그 아래 요소로 pointerover가 다시 와도(Esc 뒤 Chromium이 보낸다) 열지 않는다.
    // 스크롤·창 크기로 닫는 경로의 연결은 위 'Esc·스크롤·창 크기로 닫힌 뒤에는...' 시험(목록의 독립 링크로 이동)이 본다.
    test(`${surface}: 패널 위(항목 상자 안)에서 Esc로 닫으면 포인터가 항목 위인 채이므로, 떠났다가 다시 들어올 때까지 열리지 않는다`, async ({ page, sites }) => {
      await open(page, sites, surface, { height: 1000 });
      const entry = entryOf(page, surface, 'fx-pv-all');
      await hoverTitle(page, entry);
      const panel = previewOf(entry);
      await expect(panel).toBeVisible();
      const b = await box(entry);
      const p = await box(panel);
      const px = p.x + Math.min(40, p.width / 2); const py = p.y + 8; // 패널과 항목 상자가 겹치는 곳
      expect(py, '패널 윗부분은 항목 상자 안이다').toBeLessThan(b.y + b.height - 2);
      expect(px).toBeLessThan(b.x + b.width - 2);
      await page.mouse.move(px, py, { steps: 4 });
      await page.waitForTimeout(300);
      await expect(panel, '패널 위에 있는 동안 유지').toBeVisible();
      await page.keyboard.press('Escape');
      await expect(panel, 'Esc로 닫힘').toBeHidden();
      await page.waitForTimeout(300); // 패널이 사라진 자리 아래 요소로 오는 후속 포인터 이벤트가 지나가게
      await expect(panel, 'Esc로 닫은 뒤 포인터가 항목 위이므로 다시 열리지 않는다').toBeHidden();
      await page.mouse.move(2, 2);
      await page.waitForTimeout(250);
      const t = await titlePoint(entry);
      await page.mouse.move(t.x, t.y);
      await expect(panel, '항목을 떠났다가 다시 들어오면 열린다').toBeVisible();
    });

    test(`${surface}: 항목에서 창 밖으로 나가는 틈에 Esc로 닫아도 창으로 돌아와 항목에 닿으면 열린다(마지막 위치가 창 안에 남지 않는다)`, async ({ page, sites }) => {
      await open(page, sites, surface, { height: 1000 });
      const entry = entryOf(page, surface, 'fx-pv-all');
      await center(entry);
      const t = await titlePoint(entry);
      await freezeClock(page);
      const panel = previewOf(entry);
      await enterAt(page, t.x, t.y);
      await expect(panel).toBeVisible();
      await page.mouse.move(t.x, -10); // 창 밖(위쪽)으로
      await page.clock.runFor(50);
      await expect(panel, '벗어난 직후(유예 160ms 안)에는 열려 있다').toBeVisible();
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await page.mouse.move(t.x, t.y);
      await expect(panel, '창 밖에서 닫았으므로 돌아와 처음 닿을 때 열린다').toBeVisible();
    });

    test(`${surface}: 스크롤하면 닫힌다`, async ({ page, sites }) => {
      await open(page, sites, surface, { width: 1280, height: 420 });
      const { panel } = await nearEntryPoint(page, surface, 'fx-pv-team');
      await page.mouse.wheel(0, 160);
      await expect(panel).toBeHidden();
    });

    test(`${surface}: 창 크기를 바꾸면 닫힌다`, async ({ page, sites }) => {
      await open(page, sites, surface);
      const { panel } = await nearEntryPoint(page, surface);
      await page.setViewportSize({ width: 1100, height: 800 });
      await expect(panel).toBeHidden();
    });
  }
});

test.describe('인쇄와 테마', () => {
  test('인쇄: 패널·원본은 출력되지 않고 제목은 일반 제목 글자(색·밑줄 없음)이며 항목 전체 덮개가 없다', async ({ page, sites }) => {
    await open(page, sites, 'home');
    const entry = entryOf(page, 'home', 'fx-pv-all');
    await hoverTitle(page, entry);
    await expect(previewOf(entry)).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    const r = await page.evaluate(() => {
      const a = document.querySelector('#featured a.project-destination');
      const h = a.closest('h3');
      const after = getComputedStyle(a, '::after');
      return {
        panelDisplay: getComputedStyle(document.querySelector('.project-preview')).display,
        color: getComputedStyle(a).color, headingColor: getComputedStyle(h).color,
        underline: getComputedStyle(a).textDecorationLine,
        afterPosition: after.position,
      };
    });
    expect(r.panelDisplay).toBe('none');
    expect(r.color, '제목 링크도 일반 제목 색').toBe(r.headingColor);
    expect(r.underline).toBe('none');
    expect(r.afterPosition, '인쇄에는 항목 덮개가 없다').not.toBe('absolute');
  });

  for (const scheme of ['light', 'dark']) {
    test(`${scheme} 테마: 호버한 제목과 패널 글자의 대비가 4.5:1 이상이다`, async ({ browser, sites }) => {
      const context = await browser.newContext({ colorScheme: scheme, viewport: { width: 1280, height: 900 } });
      try {
        const page = await context.newPage();
        await page.goto(`${await sites(FIX)}projects/`);
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(scheme);
        const entry = entryOf(page, 'list', 'fx-pv-all');
        await hoverTitle(page, entry);
        const panel = previewOf(entry);
        await expect(panel).toBeVisible();
        const ratio = await page.evaluate(() => {
          const parse = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
          const lum = ([r, g, bl]) => { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
          const contrast = (fg, bg) => { const [a, c] = [lum(parse(fg)), lum(parse(bg))].sort((x, y) => y - x); return (a + 0.05) / (c + 0.05); };
          const title = document.querySelector('.project-card a.project-destination');
          const card = title.closest('.project-card');
          const dd = document.querySelector('.project-preview dd');
          const dt = document.querySelector('.project-preview dt');
          const panelBg = getComputedStyle(document.querySelector('.project-preview .preview-panel')).backgroundColor;
          return {
            title: contrast(getComputedStyle(title).color, getComputedStyle(card).backgroundColor),
            dd: contrast(getComputedStyle(dd).color, panelBg), dt: contrast(getComputedStyle(dt).color, panelBg),
            underline: getComputedStyle(title).textDecorationLine,
          };
        });
        expect(ratio.underline, '호버한 항목의 제목에 밑줄').toBe('underline');
        expect(ratio.title).toBeGreaterThanOrEqual(4.5);
        expect(ratio.dd).toBeGreaterThanOrEqual(4.5);
        expect(ratio.dt).toBeGreaterThanOrEqual(4.5);
      } finally {
        await context.close();
      }
    });
  }
});
