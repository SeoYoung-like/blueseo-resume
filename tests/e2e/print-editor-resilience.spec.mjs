// T034(Red, T033 전에 작성): 저장소 차단·실패·손상과 JS 비활성(FR-041~044, US6 AS1~4, data-model §4·§5).
// 차단은 addInitScript로 페이지 스크립트보다 먼저 주입한다. 각 경로는 별개 사례로 재현한다.
import { test, expect, readResume } from './support/site.mjs';
import { KEY, openEditor } from './support/editor.mjs';

const FAIL = '이 브라우저에서는 저장할 수 없습니다. 편집과 인쇄는 계속할 수 있습니다.';

/** 페이지 오류·콘솔 오류를 모은다(손상 데이터에서 0이어야 한다). */
function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  return errors;
}

/** 편집기를 열고 조절·나눔·인쇄 호출이 계속 되는지 확인한다. */
async function stillEditsAndPrints(page) {
  await page.locator('#print-block-select').selectOption('summary');
  const before = Number.parseInt(await page.locator('#margin-value').innerText(), 10);
  await page.locator('#space-plus').click();
  await expect(page.locator('#margin-value')).toHaveText(`${before + 2}mm`);
  await expect(page.locator('#editor-sheet [data-print-block="summary"]')).toHaveClass(/\bpe-space\b/);
  await page.locator('#print-block-select').selectOption('section-skills');
  await page.locator('#page-break').check();
  await expect(page.locator('#editor-sheet [data-print-block="section-skills"]')).toHaveClass(/\bpe-break\b/);
  await page.evaluate(() => { window.__prints = 0; window.print = () => { window.__prints += document.body.classList.contains('print-editing') ? 1 : 100; }; });
  await page.locator('#print-layout').click();
  expect(await page.evaluate(() => window.__prints)).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
}

const allDefault = (page) => page.locator('#editor-sheet [data-print-block]').evaluateAll((els) => els.every((e) => !e.classList.contains('pe-space') && !e.classList.contains('pe-break')));

const BLOCKERS = {
  'localStorage 속성 접근 자체가 SecurityError': () => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
  },
  'getItem SecurityError': () => {
    Storage.prototype.getItem = function getItem() { throw new DOMException('denied', 'SecurityError'); };
  },
  'setItem QuotaExceededError': () => {
    Storage.prototype.setItem = function setItem() { throw new DOMException('full', 'QuotaExceededError'); };
  },
  'removeItem SecurityError': () => {
    Storage.prototype.removeItem = function removeItem() { throw new DOMException('denied', 'SecurityError'); };
  },
};

test.describe('저장소 차단·실패(T034)', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1280, height: 900 }));

  test('localStorage 속성 접근 자체가 SecurityError: 열기에서 기본 배치·실패 상태, 조절·인쇄 계속, 저장도 실패 상태', async ({ page, sites }) => {
    const errors = collectErrors(page);
    await page.addInitScript(BLOCKERS['localStorage 속성 접근 자체가 SecurityError']);
    await page.goto(await sites('editor-layout'));
    await openEditor(page);
    expect(await allDefault(page)).toBe(true);
    await expect(page.locator('#editor-status')).toHaveText(FAIL);
    await expect(page.locator('#editor-status')).toHaveAttribute('data-error', 'true');
    await stillEditsAndPrints(page);
    await page.locator('#save-layout').click();
    await expect(page.locator('#editor-status')).toHaveText(FAIL);
    await page.locator('#reset-layout').click();
    await expect(page.locator('#editor-status')).toHaveText(FAIL);
    expect(await allDefault(page)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('getItem 예외: 열기에서 기본 배치·실패 상태, 조절·인쇄 계속', async ({ page, sites }) => {
    const url = await sites('editor-layout');
    await page.goto(url);
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ version: 1, savedAt: '2026-12-10T12:00:00.000Z', blocks: { summary: { spaceBeforeMm: 8, startNewPage: false } } })), KEY);
    await page.addInitScript(BLOCKERS['getItem SecurityError']);
    await page.reload();
    await openEditor(page);
    expect(await allDefault(page), '읽지 못한 저장본은 적용하지 않음').toBe(true);
    await expect(page.locator('#editor-status')).toHaveText(FAIL);
    await stillEditsAndPrints(page);
  });

  test('setItem 예외: 조절 값 유지, 임시저장은 실패 상태, 계속 조절·인쇄', async ({ page, sites }) => {
    await page.addInitScript(BLOCKERS['setItem QuotaExceededError']);
    await page.goto(await sites('editor-layout'));
    await page.evaluate((k) => localStorage.removeItem(k), KEY);
    await openEditor(page);
    await expect(page.locator('#editor-status')).toHaveText('');
    await page.locator('#print-block-select').selectOption('summary');
    await page.locator('#space-plus').click();
    await page.locator('#save-layout').click();
    await expect(page.locator('#editor-status')).toHaveText(FAIL);
    await expect(page.locator('#margin-value')).toHaveText('2mm');
    await page.locator('#space-plus').click();
    await expect(page.locator('#margin-value')).toHaveText('4mm');
    await stillEditsAndPrints(page);
  });

  test('removeItem 예외: 초기화는 기본 배치를 표시하고 실패 상태', async ({ page, sites }) => {
    await page.goto(await sites('editor-layout'));
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ version: 1, savedAt: '2026-12-10T12:00:00.000Z', blocks: { summary: { spaceBeforeMm: 8, startNewPage: false }, 'section-skills': { spaceBeforeMm: 0, startNewPage: true } } })), KEY);
    await page.addInitScript(BLOCKERS['removeItem SecurityError']);
    await page.reload();
    await openEditor(page);
    await expect(page.locator('#editor-sheet [data-print-block="summary"]')).toHaveClass(/\bpe-space\b/);
    await page.locator('#reset-layout').click();
    expect(await allDefault(page)).toBe(true);
    await page.locator('#print-block-select').selectOption('summary');
    await expect(page.locator('#margin-value')).toHaveText('0mm');
    await expect(page.locator('#editor-status')).toHaveText(FAIL);
    await stillEditsAndPrints(page);
  });
});

test.describe('손상 저장값(T034)', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1280, height: 900 }));

  const put = async (page, sites, value) => {
    const errors = collectErrors(page);
    await page.goto(await sites('editor-layout'));
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, value]);
    await page.reload();
    await openEditor(page);
    return errors;
  };

  for (const [name, raw] of [
    ['비JSON', '{oops'],
    ['version 2', JSON.stringify({ version: 2, savedAt: '2026-12-10T12:00:00.000Z', blocks: { summary: { spaceBeforeMm: 8, startNewPage: false } } })],
    ['blocks 배열', JSON.stringify({ version: 1, savedAt: '2026-12-10T12:00:00.000Z', blocks: [] })],
  ]) {
    test(`전체 손상(${name}): 기본 배치, 상태 없음, 콘솔 오류 없음, 조절·인쇄 계속`, async ({ page, sites }) => {
      const errors = await put(page, sites, raw);
      expect(await allDefault(page)).toBe(true);
      await expect(page.locator('#editor-status')).toHaveText('');
      await stillEditsAndPrints(page);
      expect(errors).toEqual([]);
    });
  }

  test('블록 단위 오류: 오류 블록만 기본값, 나머지 복원', async ({ page, sites }) => {
    const exp = `exp-${readResume('editor-layout').experience[0].id}`;
    const errors = await put(page, sites, JSON.stringify({ version: 1, savedAt: '2026-12-10T12:00:00.000Z', blocks: { summary: { spaceBeforeMm: 25, startNewPage: false }, [exp]: { spaceBeforeMm: 8, startNewPage: false }, 'section-skills': { spaceBeforeMm: 2, startNewPage: 'yes' }, 'proj-sample-support-triage': { spaceBeforeMm: 0, startNewPage: true } } }));
    const state = await page.locator('#editor-sheet [data-print-block]').evaluateAll((els) => Object.fromEntries(els.map((e) => [e.dataset.printBlock, [e.style.getPropertyValue('--pe-extra') || '0mm', e.classList.contains('pe-break')]])));
    expect(state.summary).toEqual(['0mm', false]);
    expect(state['section-skills']).toEqual(['0mm', false]);
    expect(state[exp]).toEqual(['8mm', false]);
    expect(state['proj-sample-support-triage']).toEqual(['0mm', true]);
    await expect(page.locator('#editor-status')).toHaveText(/^저장됨 · \d{2}:\d{2}$/);
    expect(errors).toEqual([]);
  });

  for (const savedAt of [undefined, 'Thu, 10 Dec 2026 12:00:00 GMT', '2026-02-30T12:00:00.000Z']) {
    test(`savedAt 손상(${savedAt ?? '누락'}): 유효 블록 복원, 시각 없는 "저장됨"`, async ({ page, sites }) => {
      const errors = await put(page, sites, JSON.stringify({ version: 1, savedAt, blocks: { summary: { spaceBeforeMm: 6, startNewPage: false } } }));
      await expect(page.locator('#editor-status')).toHaveText('저장됨');
      await page.locator('#print-block-select').selectOption('summary');
      await expect(page.locator('#margin-value')).toHaveText('6mm');
      expect(errors).toEqual([]);
    });
  }
});

test.describe('JS 비활성(T034, 특성화)', () => {
  test.use({ javaScriptEnabled: false });
  for (const [path, check] of [['', 'main#resume h1'], ['projects/', 'main h1'], ['about/', 'main h1']]) {
    test(`/${path}: 본문·메뉴 표시, PDF로 저장 미표시, 홈에는 기본 PDF 다운로드`, async ({ page, sites }) => {
      await page.goto(`${await sites('editor-layout')}${path}`);
      await expect(page.locator(check)).toBeVisible();
      await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(3);
      await expect(page.getByRole('button', { name: 'PDF로 저장' })).toHaveCount(0);
      await expect(page.locator('#print-editor')).toBeHidden();
      if (path === '') await expect(page.getByRole('link', { name: '기본 PDF 다운로드' })).toBeVisible();
    });
  }
});
