// T032(Red, 디자인 비의존 행동): 인쇄 편집기(FR-032~036·040~042·061, US5 AS1~9, data-model §3~§5).
// 기본 사이트와 순서 변경 fixture(print-reorder)를 /blueseo-resume/ 접두사로 서빙한다.
import { test, expect, PUBLIC_BASE, readResume } from './support/site.mjs';
import { KEY, openEditor, titleTops, squash } from './support/editor.mjs';
import { readPdf } from '../../scripts/pdf-read.mjs';
import { toPublicUrl } from '../../docs/assets/print-layout.js';

async function choose(page, id) {
  await page.locator('#print-block-select').selectOption(id);
  await expect(page.locator('#print-block-select')).toHaveValue(id);
}

async function stubPrint(page) {
  await page.evaluate(() => {
    window.__printCalls = [];
    window.print = () => {
      const out = document.querySelector('#print-output');
      window.__printCalls.push({
        editing: document.body.classList.contains('print-editing'),
        blocks: [...out.querySelectorAll('[data-print-block]')].map((b) => ({
          id: b.dataset.printBlock,
          extra: b.style.getPropertyValue('--pe-extra'),
          space: b.classList.contains('pe-space'),
          brk: b.classList.contains('pe-break'),
        })),
        markers: out.querySelectorAll('.page-marker, [data-screen-only]').length,
        dialogOpen: document.querySelector('#print-editor').open,
      });
    };
  });
}

test.describe('인쇄 편집기(T032)', () => {
  test.beforeEach(async ({ page, sites }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(await sites('editor-layout'));
    await page.evaluate((k) => localStorage.removeItem(k), KEY);
  });

  test('열기: 원본은 그대로, 복사본 표시·id 중복 0·참조 관계 유지·화면 전용 제거, 편집 영역 제목에 포커스', async ({ page }) => {
    const originalIds = await page.locator('main#resume [data-print-block]').evaluateAll((els) => els.map((e) => e.dataset.printBlock));
    await openEditor(page);
    await expect(page.locator('#editor-title')).toBeFocused();
    await expect(page.locator('#editor-title')).toHaveText('인쇄 편집');
    expect(await page.locator('#editor-sheet [data-print-block]').evaluateAll((els) => els.map((e) => e.dataset.printBlock))).toEqual(originalIds);
    await expect(page.locator('main#resume [data-print-block]')).toHaveCount(originalIds.length);
    await expect(page.locator('main')).toHaveCount(1);
    const report = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
      const copy = document.querySelector('#editor-sheet');
      const refs = [...copy.querySelectorAll('[aria-labelledby], [aria-describedby], label[for], [aria-controls]')]
        .flatMap((el) => ['aria-labelledby', 'aria-describedby', 'for', 'aria-controls'].flatMap((a) => (el.getAttribute(a) ?? '').split(/\s+/).filter(Boolean)));
      return {
        duplicates: ids.filter((id, i) => ids.indexOf(id) !== i),
        dangling: refs.filter((id) => !copy.querySelector(`#${CSS.escape(id)}`)),
        refCount: refs.length,
        screenOnly: copy.querySelectorAll('[data-screen-only], #open-editor, .profile-actions').length,
      };
    });
    expect(report.duplicates).toEqual([]);
    expect(report.refCount).toBeGreaterThan(0);
    expect(report.dangling, '복사본 안 참조가 복사본 안 요소를 가리킨다').toEqual([]);
    expect(report.screenOnly).toBe(0);
  });

  test('복사본 내부 링크는 기본 PDF와 같은 함수로 만든 공개 URL, 외부·mailto는 그대로', async ({ page }) => {
    const pageUrl = page.url();
    // 화면 전용(기본 PDF 다운로드)은 복사본에 없다
    const hrefs = await page.locator('main#resume a[href]').evaluateAll((as) => as.filter((a) => !a.closest('[data-screen-only]')).map((a) => a.getAttribute('href')));
    expect(hrefs.length).toBeGreaterThan(0);
    await openEditor(page);
    const copied = await page.locator('#editor-sheet a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(copied).toEqual(hrefs.map((h) => toPublicUrl(h, pageUrl, PUBLIC_BASE)));
    expect(copied.filter((h) => h.startsWith('http://127.0.0.1'))).toEqual([]);
    expect(copied.some((h) => h.startsWith(`${PUBLIC_BASE}projects/`))).toBe(true);
    // 원본 링크는 바뀌지 않는다
    expect(await page.locator('main#resume a[href]').evaluateAll((as) => as.filter((a) => !a.closest('[data-screen-only]')).map((a) => a.getAttribute('href')))).toEqual(hrefs);
  });

  test('블록 선택 목록: 원본 순서의 ID, "이름 · 여백"과 새 페이지 표시, 보조행 전체 이름', async ({ page }) => {
    await openEditor(page);
    const expected = await page.locator('main#resume [data-print-block]').evaluateAll((els) => els.map((e) => ({ value: e.dataset.printBlock, label: e.dataset.blockLabel })));
    const options = await page.locator('#print-block-select option').evaluateAll((os) => os.map((o) => ({ value: o.value, text: o.textContent })));
    expect(options).toEqual(expected.map((e) => ({ value: e.value, text: `${e.label} · 0mm` })));
    const triage = 'proj-sample-support-triage';
    await choose(page, triage);
    await page.locator('#page-break').check();
    await page.locator('#space-plus').click();
    const label = expected.find((e) => e.value === triage).label;
    await expect(page.locator(`#print-block-select option[value="${triage}"]`)).toHaveText(`${label} · 2mm · 새 페이지`);
    await expect(page.locator('#selected-block-name')).toHaveText(label);
    await expect(page.locator('#margin-value')).toHaveText('2mm');
  });

  test('추가 여백 8mm: 0mm 복사본 기준 선택 블록 제목 줄과 이후 블록 +8mm(±0.5mm), 이전 블록 그대로. 0mm에는 공간 요소 없음', async ({ page }) => {
    await openEditor(page);
    const base = await titleTops(page);
    const noSpacer = await page.locator('#editor-sheet [data-print-block]').evaluateAll((els) => els.map((e) => getComputedStyle(e, '::before').content));
    expect(new Set(noSpacer)).toEqual(new Set(['none']));
    const target = `exp-${readResume('editor-layout').experience[0].id}`;
    await choose(page, target);
    for (let i = 0; i < 4; i += 1) await page.locator('#space-plus').click();
    await expect(page.locator('#margin-value')).toHaveText('8mm');
    const moved = await titleTops(page);
    const ids = Object.keys(base);
    const at = ids.indexOf(target);
    expect(at).toBeGreaterThan(0);
    for (const [i, id] of ids.entries()) {
      const delta = moved[id] - base[id];
      if (i < at) expect(Math.abs(delta), `${id} 이전 블록`).toBeLessThanOrEqual(0.1);
      else expect(Math.abs(delta - 8), `${id} ${delta.toFixed(2)}mm`).toBeLessThanOrEqual(0.5);
    }
    const block = page.locator(`#editor-sheet [data-print-block="${target}"]`);
    await expect(block).toHaveClass(/\bpe-space\b/);
    expect(await block.evaluate((e) => e.style.getPropertyValue('--pe-extra'))).toBe('8mm');
  });

  test('여백 한계: 13번 늘려도 24mm, 0mm에서 줄이면 0mm, 끝에서 버튼 aria-disabled', async ({ page }) => {
    await openEditor(page);
    await choose(page, 'summary');
    await expect(page.locator('#space-minus')).toHaveAttribute('aria-disabled', 'true');
    // aria-disabled 버튼은 포커스·누름을 유지하고 값만 멈춘다(Playwright는 aria-disabled를 비활성으로 보므로 force)
    await page.locator('#space-minus').click({ force: true });
    await expect(page.locator('#margin-value')).toHaveText('0mm');
    for (let i = 0; i < 13; i += 1) await page.locator('#space-plus').click({ force: true });
    await expect(page.locator('#margin-value')).toHaveText('24mm');
    await expect(page.locator('#space-plus')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#space-minus')).toHaveAttribute('aria-disabled', 'false');
  });

  test('새 페이지 토글: 화면 표식과 .pe-break, 인쇄 버튼 PDF에서 그 블록이 새 페이지 첫 줄', async ({ page }) => {
    await openEditor(page);
    const triage = 'proj-sample-support-triage';
    await choose(page, triage);
    await page.locator('#page-break').check();
    const block = page.locator(`#editor-sheet [data-print-block="${triage}"]`);
    await expect(block).toHaveClass(/\bpe-break\b/);
    await expect(block.locator('.page-marker')).toHaveText('수동 페이지 시작');
    await expect(block.locator('.page-marker')).toBeVisible();
    await stubPrint(page);
    await page.locator('#print-layout').click();
    const title = (await block.locator('h3').innerText()).trim();
    const { pages } = await readPdf(await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true }));
    const at = pages.findIndex((p) => squash(p.text).includes(squash(title)));
    expect(at, '제목이 있는 쪽').toBeGreaterThan(0);
    expect(squash(pages[at].text).startsWith(squash(title)), `새 페이지 첫 줄: ${pages[at].text.slice(0, 40)}`).toBe(true);
    expect(squash(pages[at - 1].text).length, '앞 쪽이 빈 장이 아님').toBeGreaterThan(0);
  });

  test('첫 출력 블록은 새 페이지 불가: 체크박스 비활성·안내 연결', async ({ page }) => {
    await openEditor(page);
    await choose(page, 'profile');
    await expect(page.locator('#page-break')).toBeDisabled();
    await expect(page.locator('#first-block-hint')).toBeVisible();
    await expect(page.locator('#first-block-hint')).toHaveText('첫 항목은 새 페이지로 시작하지 않습니다.');
    await expect(page.locator('#page-break')).toHaveAttribute('aria-describedby', 'first-block-hint');
    await choose(page, 'summary');
    await expect(page.locator('#page-break')).toBeEnabled();
    await expect(page.locator('#first-block-hint')).toBeHidden();
  });

  test('임시저장 → 새로고침 → 다시 열면 복원과 "저장됨 · 시각", 이후 변경은 "저장되지 않은 변경"', async ({ page }) => {
    await openEditor(page);
    const exp = `exp-${readResume('editor-layout').experience[0].id}`;
    await choose(page, exp);
    for (let i = 0; i < 4; i += 1) await page.locator('#space-plus').click();
    await expect(page.locator('#editor-status')).toHaveText('저장되지 않은 변경');
    await choose(page, 'proj-sample-support-triage');
    await page.locator('#page-break').check();
    await page.locator('#save-layout').click();
    await expect(page.locator('#editor-status')).toHaveText(/^저장됨 · \d{2}:\d{2}$/);
    await expect(page.locator('#editor-status')).toHaveAttribute('aria-live', 'polite');
    const saved = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY));
    expect(saved).toEqual({ version: 1, savedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/), blocks: { [exp]: { spaceBeforeMm: 8, startNewPage: false }, 'proj-sample-support-triage': { spaceBeforeMm: 0, startNewPage: true } } });
    await page.reload();
    await openEditor(page);
    await expect(page.locator('#editor-status')).toHaveText(/^저장됨 · \d{2}:\d{2}$/);
    await choose(page, exp);
    await expect(page.locator('#margin-value')).toHaveText('8mm');
    await choose(page, 'proj-sample-support-triage');
    await expect(page.locator('#page-break')).toBeChecked();
    await page.locator('#space-plus').click();
    await expect(page.locator('#editor-status')).toHaveText('저장되지 않은 변경');
  });

  test('닫기 → 다시 열기: 탭 메모리의 편집 값·상태 유지, 닫기 버튼과 Esc 모두 PDF로 저장에 포커스', async ({ page }) => {
    await openEditor(page);
    await choose(page, 'summary');
    await page.locator('#space-plus').click();
    await page.locator('#close-editor').click();
    await expect(page.locator('#print-editor')).toHaveJSProperty('open', false);
    await expect(page.locator('#open-editor')).toBeFocused();
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY), '닫기는 저장하지 않는다').toBeNull();
    await openEditor(page);
    await expect(page.locator('#print-block-select')).toHaveValue('summary');
    await expect(page.locator('#margin-value')).toHaveText('2mm');
    await expect(page.locator('#editor-status')).toHaveText('저장되지 않은 변경');
    await page.keyboard.press('Escape');
    await expect(page.locator('#print-editor')).toHaveJSProperty('open', false);
    await expect(page.locator('#open-editor')).toBeFocused();
  });

  test('기본 배치로 초기화: 값과 저장본 삭제, 다시 열어도 기본', async ({ page }) => {
    await openEditor(page);
    await choose(page, 'summary');
    await page.locator('#space-plus').click();
    await page.locator('#save-layout').click();
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).not.toBeNull();
    await page.locator('#reset-layout').click();
    await expect(page.locator('#margin-value')).toHaveText('0mm');
    await expect(page.locator('#editor-status')).toHaveText('');
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
    await page.locator('#close-editor').click();
    await openEditor(page);
    await choose(page, 'summary');
    await expect(page.locator('#margin-value')).toHaveText('0mm');
    await page.reload();
    await openEditor(page);
    await choose(page, 'summary');
    await expect(page.locator('#margin-value')).toHaveText('0mm');
  });

  test('인쇄 / PDF 저장: 호출 시점 body.print-editing·출력 복사본에 적용값, 취소(반환) 후 편집 상태 유지, afterprint 뒤 정리', async ({ page }) => {
    await openEditor(page);
    const exp = `exp-${readResume('editor-layout').experience[0].id}`;
    await choose(page, exp);
    for (let i = 0; i < 4; i += 1) await page.locator('#space-plus').click();
    await choose(page, 'proj-sample-support-triage');
    await page.locator('#page-break').check();
    await stubPrint(page);
    await page.locator('#print-layout').click();
    const [call] = await page.evaluate(() => window.__printCalls);
    expect(call.editing).toBe(true);
    expect(call.dialogOpen).toBe(true);
    expect(call.markers, '출력 복사본에 화면 표식 없음').toBe(0);
    expect(call.blocks.find((b) => b.id === exp)).toEqual({ id: exp, extra: '8mm', space: true, brk: false });
    expect(call.blocks.find((b) => b.id === 'proj-sample-support-triage')).toMatchObject({ brk: true, space: false });
    expect(call.blocks.filter((b) => b.space || b.brk)).toHaveLength(2);
    // 반환 직후(취소 모사): 편집기와 값 유지, afterprint 전까지 출력 상태 유지
    await expect(page.locator('#print-editor')).toHaveJSProperty('open', true);
    await expect(page.locator('body')).toHaveClass(/\bprint-editing\b/);
    await expect(page.locator('#page-break')).toBeChecked();
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(page.locator('body')).not.toHaveClass(/\bprint-editing\b/);
    await expect(page.locator('#print-output [data-print-block]')).toHaveCount(0);
    await expect(page.locator('#print-editor')).toHaveJSProperty('open', true);
    await expect(page.locator('#page-break')).toBeChecked();
  });

  test('키보드만: 메뉴 → 기본 PDF → PDF로 저장 → 편집 도구, 값 조절·나눔·저장·닫기, 대화상자 안에서 Tab 순환', async ({ page }) => {
    await page.keyboard.press('Tab');
    const order = [];
    for (let i = 0; i < 5; i += 1) {
      order.push(await page.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim()));
      if (i < 4) await page.keyboard.press('Tab');
    }
    expect(order).toEqual(['홈(이력서)', '프로젝트', '자기소개서', '↓기본 PDF 다운로드', 'open-editor']);
    await page.keyboard.press('Enter');
    await expect(page.locator('#editor-title')).toBeFocused();
    const seen = [];
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab');
      seen.push(await page.evaluate(() => document.activeElement.id));
    }
    // 첫 블록(프로필) 선택 중이라 새 페이지 체크박스는 비활성(Tab 순서에서 빠짐). 1280px에서는 이동 버튼이 숨는다.
    const cycle = ['close-editor', 'print-block-select', 'space-minus', 'space-plus', 'save-layout', 'reset-layout', 'print-layout'];
    expect(seen.slice(0, cycle.length)).toEqual(cycle);
    expect(seen.slice(cycle.length), '마지막 다음은 첫 도구로 순환').toEqual(cycle.slice(0, seen.length - cycle.length));
    await page.locator('#close-editor').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('#print-layout'), '첫 도구에서 Shift+Tab은 마지막으로').toBeFocused();
    // 선택 상자: 화살표로 둘째 블록(소개) 선택 → 여백 + → 나눔 → 저장
    await page.locator('#print-block-select').focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#print-block-select')).toHaveValue('summary');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(page.locator('#space-plus')).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await expect(page.locator('#margin-value')).toHaveText('4mm');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await expect(page.locator('#page-break')).toBeChecked();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('#editor-status')).toHaveText(/^저장됨 · /);
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY)).blocks).toEqual({ summary: { spaceBeforeMm: 4, startNewPage: true } });
    await page.keyboard.press('Escape');
    await expect(page.locator('#open-editor')).toBeFocused();
  });
});

test.describe('순서 변경 원고(T032, data-model §3)', () => {
  test('print-reorder: 저장본 ID로 복원, 현재 첫 경력·첫 대표 블록이 섹션 제목을 가진다', async ({ page, sites }) => {
    const reorder = readResume('print-reorder');
    const commerce = `exp-${readResume('editor-layout').experience[0].id}`;
    const saved = JSON.stringify({ version: 1, savedAt: '2026-12-10T12:00:00.000Z', blocks: { [commerce]: { spaceBeforeMm: 8, startNewPage: false }, 'proj-sample-support-triage': { spaceBeforeMm: 0, startNewPage: true }, 'proj-sample-policy-rag': { spaceBeforeMm: 4, startNewPage: false }, 'exp-gone': { spaceBeforeMm: 2, startNewPage: false } } });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(await sites('print-reorder'));
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, saved]);
    await page.reload();
    await openEditor(page);
    const ids = await page.locator('#editor-sheet [data-print-block]').evaluateAll((els) => els.map((e) => e.dataset.printBlock));
    expect(ids.filter((id) => /^(exp|proj)-/.test(id))).toEqual([`exp-${reorder.experience[0].id}`, commerce, 'proj-sample-support-triage', 'proj-sample-policy-rag']);
    await expect(page.locator(`#editor-sheet [data-print-block="exp-${reorder.experience[0].id}"] h2`)).toHaveText('경력');
    await expect(page.locator(`#editor-sheet [data-print-block="${commerce}"] h2`)).toHaveCount(0);
    await expect(page.locator('#editor-sheet [data-print-block="proj-sample-support-triage"] h2')).toHaveText('대표 프로젝트');
    await choose(page, commerce);
    await expect(page.locator('#margin-value')).toHaveText('8mm');
    await choose(page, 'proj-sample-support-triage');
    await expect(page.locator('#page-break')).toBeChecked();
    await expect(page.locator('#editor-sheet [data-print-block="proj-sample-support-triage"]')).toHaveClass(/\bpe-break\b/);
    await choose(page, 'proj-sample-policy-rag');
    await expect(page.locator('#margin-value')).toHaveText('4mm');
    await choose(page, `exp-${reorder.experience[0].id}`);
    await expect(page.locator('#margin-value')).toHaveText('0mm');
    // 다시 저장하면 없는 ID는 빠진다
    await page.locator('#save-layout').click();
    expect(Object.keys(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY)).blocks)).toEqual([commerce, 'proj-sample-support-triage', 'proj-sample-policy-rag']);
  });
});
