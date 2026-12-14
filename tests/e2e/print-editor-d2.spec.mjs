// T049: D2 편집기 형태(O-07 네이티브 <dialog> 전체 오버레이)와 D1-04·D1-05 화면 요구.
// 오버레이: 공개 페이지 inert, 모달·전체 화면, 배경 스크롤 고정·닫은 뒤 위치 유지, 포커스 가둠.
// D1-04: 선택 상자 화살표 앞 32px·말줄임, 옵션에 이름·여백·나눔, 보조행 전체 이름. D1-05: 1120px 미만 이동·복귀, 이상은 두 열·선택 표시.
import { test, expect, readResume } from './support/site.mjs';
import { openEditor } from './support/editor.mjs';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const LONG = 'proj-sample-policy-rag';

/** 미리보기에서 테두리(outline)가 그려진 요소들: 선택 블록 ID와 태그. */
const outlined = (page) => page.evaluate(() => [...document.querySelectorAll('#editor-sheet *')]
  .filter((el) => getComputedStyle(el).outlineStyle !== 'none' && el !== document.activeElement)
  .map((el) => ({ block: (el.matches('[data-print-block]') ? el : el.querySelector('[data-print-block]')).dataset.printBlock, tag: el.tagName })));

test.describe('D2 편집기 형태(T049)', () => {
  test('오버레이: 모달 전체 화면, 열린 동안 공개 페이지 inert·배경 스크롤 고정, 닫으면 원래 스크롤 위치와 포커스', async ({ page, sites }) => {
    await page.setViewportSize({ width: 768, height: 700 });
    await page.goto(await sites('editor-layout'));
    await page.evaluate(() => window.scrollTo(0, 120));
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBeGreaterThan(0);
    await openEditor(page);
    const s = await page.evaluate(() => {
      const d = document.querySelector('#print-editor');
      const r = d.getBoundingClientRect();
      const hit = document.elementFromPoint(innerWidth / 2, innerHeight - 5);
      return {
        modal: d.matches(':modal'),
        rect: [r.x, r.y, r.width, r.height],
        viewport: [document.documentElement.clientWidth, innerHeight],
        inert: document.querySelector('#public-page').inert,
        hitInside: d.contains(hit),
        rootOverflow: getComputedStyle(document.documentElement).overflowY,
      };
    });
    expect(s.modal).toBe(true);
    expect(s.rect[0]).toBe(0);
    expect(s.rect[1]).toBe(0);
    expect(s.rect[2]).toBeGreaterThanOrEqual(s.viewport[0]);
    expect(s.rect[3]).toBe(s.viewport[1]);
    expect(s.inert).toBe(true);
    expect(s.hitInside, '화면 아래 끝도 편집기').toBe(true);
    expect(s.rootOverflow).toBe('hidden');
    await page.mouse.move(384, 600);
    await page.mouse.wheel(0, 2000);
    await expect.poll(() => page.evaluate(() => document.querySelector('#print-editor').scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY), '배경은 움직이지 않는다').toBe(y);
    await page.locator('#close-editor').click();
    // 대화상자는 동기적으로 닫히지만 네이티브 close 이벤트(inert 해제·포커스 복귀)는 그 뒤 작업으로 온다(Q-006-01 실측 약 14~16ms).
    // 즉시 스냅숏 대신 재시도 단언으로 close 처리 결과를 기다린 뒤 같은 조건을 본다.
    await expect(page.locator('#print-editor')).toHaveJSProperty('open', false);
    await expect(page.locator('#public-page')).toHaveJSProperty('inert', false);
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
    await expect(page.locator('#open-editor')).toBeFocused();
  });

  for (const width of [360, 1280]) {
    test(`${width}px 포커스 가둠: 마지막 도구 다음은 첫 도구, 제목·첫 도구에서 Shift+Tab은 마지막`, async ({ page, sites }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(await sites('editor-layout'));
      await openEditor(page);
      await page.keyboard.press('Shift+Tab');
      await expect(page.locator('#print-layout')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.locator('#close-editor')).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(page.locator('#print-layout')).toBeFocused();
      const visited = [];
      for (let i = 0; i < 20; i += 1) {
        await page.keyboard.press('Tab');
        visited.push(await page.evaluate(() => (document.querySelector('#print-editor').contains(document.activeElement) ? document.activeElement.id || document.activeElement.tagName : `OUT:${document.activeElement.tagName}`)));
      }
      expect(visited.filter((v) => v.startsWith('OUT:'))).toEqual([]);
      expect(visited.includes('view-selected')).toBe(width < 1120);
    });
  }

  test('D1-04 선택 상자: 화살표 앞 32px·말줄임, 옵션에 이름·여백·나눔, 보조행에 전체 이름(360px)', async ({ page, sites }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(await sites('editor-layout'));
    await openEditor(page);
    const select = page.locator('#print-block-select');
    await select.selectOption(LONG);
    await page.locator('#page-break').check();
    await page.locator('#space-plus').click();
    const label = await page.locator(`#editor-sheet [data-print-block="${LONG}"]`).getAttribute('data-block-label');
    const st = await select.evaluate((el) => {
      const c = getComputedStyle(el);
      const wrap = el.parentElement.getBoundingClientRect();
      return { pr: parseFloat(c.paddingRight), overflow: c.textOverflow, ws: c.whiteSpace, ov: c.overflowX, clipped: el.scrollWidth > el.clientWidth, inside: el.getBoundingClientRect().right <= wrap.right + 0.5 };
    });
    expect(st.pr).toBeGreaterThanOrEqual(32);
    expect(st.overflow).toBe('ellipsis');
    expect(st.ws).toBe('nowrap');
    expect(st.inside).toBe(true);
    await expect(page.locator(`#print-block-select option[value="${LONG}"]`)).toHaveText(`${label} · 2mm · 새 페이지`);
    const name = page.locator('#selected-block-name');
    await expect(name).toHaveText(label);
    expect(await name.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('normal');
    expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.locator('#margin-value')).toHaveText('2mm');
    await expect(page.locator('#page-break')).toBeChecked();
    expect(await page.evaluate(() => document.querySelector('#print-editor').scrollWidth <= document.querySelector('#print-editor').clientWidth), '가로 넘침 없음').toBe(true);
  });

  for (const width of [360, 768, 1119]) {
    test(`D1-05 ${width}px: 미리보기에서 보기 → 선택 묶음 스크롤·포커스, 편집 도구로 → 선택 상자 복귀`, async ({ page, sites }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(await sites('editor-layout'));
      await openEditor(page);
      await page.locator('#print-block-select').selectOption('section-certifications');
      const jump = page.locator('#view-selected');
      await expect(jump).toBeVisible();
      await expect(page.locator('#back-to-tools')).toBeHidden();
      await jump.click();
      const block = page.locator('#editor-sheet [data-print-block="section-certifications"]');
      await expect(block).toBeFocused();
      await expect(block).toBeInViewport();
      await expect(block).toHaveAttribute('data-selected', 'true');
      const back = page.locator('#back-to-tools');
      await expect(back).toBeVisible();
      await expect(back).toBeInViewport();
      await back.click();
      await expect(page.locator('#print-block-select')).toBeFocused();
      await expect(page.locator('#print-block-select')).toBeInViewport();
      await expect(back).toBeHidden();
    });
  }

  for (const width of [360, 768]) {
    test(`D1-05 ${width}px 키보드만: 미리보기에서 보기(Enter) → 선택 묶음 포커스에서 Tab은 편집 도구로, Shift+Tab도 대화상자 안, Enter로 선택 상자 복귀`, async ({ page, sites }) => {
      await page.setViewportSize({ width, height: 520 });
      await page.goto(await sites('editor-layout'));
      await openEditor(page);
      const id = 'section-certifications';
      await page.locator('#print-block-select').selectOption(id);
      const block = page.locator(`#editor-sheet [data-print-block="${id}"]`);
      const label = await block.getAttribute('data-block-label');
      const jumpByKeyboard = async () => {
        await page.locator('#view-selected').focus();
        await page.keyboard.press('Enter');
        // 기존 동작: 선택 묶음으로 스크롤·포커스, 보조행에 전체 이름
        await expect(block).toBeFocused();
        await expect(block).toBeInViewport();
        await expect(page.locator('#selected-block-name')).toHaveText(label);
        await expect(page.locator('#back-to-tools')).toBeVisible();
      };
      const active = () => page.evaluate(() => ({ id: document.activeElement.id, tag: document.activeElement.tagName, inside: document.querySelector('#print-editor').contains(document.activeElement) && document.activeElement !== document.querySelector('#print-editor') }));
      await jumpByKeyboard();
      await page.keyboard.press('Shift+Tab');
      expect(await active(), '선택 묶음에서 Shift+Tab 한 번: 대화상자 안 마지막 도구').toEqual({ id: 'print-layout', tag: 'BUTTON', inside: true });
      await jumpByKeyboard();
      await page.keyboard.press('Tab');
      expect(await active(), '선택 묶음에서 Tab 한 번: 편집 도구로').toEqual({ id: 'back-to-tools', tag: 'BUTTON', inside: true });
      await page.keyboard.press('Enter');
      await expect(page.locator('#print-block-select')).toBeFocused();
      await expect(page.locator('#print-block-select')).toBeInViewport();
      await expect(page.locator('#print-block-select')).toHaveValue(id);
      await expect(page.locator('#back-to-tools')).toBeHidden();
      // 복귀 뒤 도구 순환은 그대로
      await page.keyboard.press('Tab');
      await expect(page.locator('#space-minus')).toBeFocused();
    });
  }

  // fix-006 F-006: 실제 Windows Chrome·Edge는 고전 스크롤바(약 15~17px)가 대화상자 폭을 차지한다. Playwright headless는
  // --hide-scrollbars라 폭 0이므로 ::-webkit-scrollbar 17px로 같은 조건을 만든다(뷰포트 1120 = 미디어 조건, dialog.clientWidth < 1120).
  for (const width of [1119, 1120, 1280]) {
    test(`F-006 ${width}px 스크롤바가 폭을 차지할 때: ${width < 1120 ? '좁은 화면 이동·복귀' : '두 열·이동 버튼 없음·아래쪽 선택 묶음 자동 노출'}`, async ({ page, sites }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(await sites('editor-layout'));
      await page.addStyleTag({ content: '#print-editor { scrollbar-gutter: stable; } #print-editor::-webkit-scrollbar { width: 17px; } #print-editor::-webkit-scrollbar-thumb { background: #94a3b8; }' });
      await openEditor(page);
      const env = await page.evaluate(() => ({ vw: innerWidth, client: document.querySelector('#print-editor').clientWidth, wide: matchMedia('(min-width: 1120px)').matches }));
      expect(env.vw).toBe(width);
      expect(env.client, '스크롤바가 대화상자 폭을 차지').toBeLessThanOrEqual(width - 15);
      expect(env.wide).toBe(width >= 1120);
      const id = 'section-certifications';
      const block = page.locator(`#editor-sheet [data-print-block="${id}"]`);
      await expect(block, '선택 전에는 화면 아래에 있음').not.toBeInViewport();
      if (width < 1120) {
        await expect(page.locator('#view-selected')).toBeVisible();
        await page.locator('#print-block-select').selectOption(id);
        await page.locator('#view-selected').focus();
        await page.keyboard.press('Enter');
        await expect(block).toBeFocused();
        await expect(block).toBeInViewport();
        await page.keyboard.press('Tab');
        await expect(page.locator('#back-to-tools')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('#print-block-select')).toBeFocused();
      } else {
        await expect(page.locator('#view-selected')).toBeHidden();
        await expect(page.locator('#back-to-tools')).toBeHidden();
        const [tools, preview] = await Promise.all(['.editor-controls', '.preview-region'].map((s) => page.locator(s).boundingBox()));
        expect(tools.x + tools.width).toBeLessThan(preview.x);
        await page.locator('#print-block-select').selectOption(id);
        await expect(block).toBeInViewport();
        await expect(page.locator('.editor-controls')).toBeInViewport();
      }
    });
  }

  // fix-006 D2-01: 선택 테두리는 화면의 항목 전체(경력·대표 프로젝트는 article, 상세 보기 포함). 인쇄 블록 속성은 .print-lead 그대로.
  for (const width of [360, 1120]) {
    test(`D2-01 ${width}px: 첫·후속 대표 항목과 첫 경력을 각각 고르면 항목 전체 하나만 테두리, 상세 보기 포함`, async ({ page, sites }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(await sites('editor-layout'));
      await openEditor(page);
      for (const id of ['proj-sample-policy-rag', 'proj-sample-support-triage', `exp-${readResume('editor-layout').experience[0].id}`, 'summary']) {
        await page.locator('#print-block-select').selectOption(id);
        const item = id.startsWith('proj-') || id.startsWith('exp-') ? 'ARTICLE' : 'DIV';
        expect(await outlined(page), id).toEqual([{ block: id, tag: item }]);
        const geo = await page.locator(`#editor-sheet [data-print-block="${id}"]`).evaluate((b) => {
          const box = (b.closest('article') ?? b).getBoundingClientRect();
          const inside = (el) => { const r = el.getBoundingClientRect(); return r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5; };
          const link = b.closest('article')?.querySelector('.inline-link');
          return { lead: b.classList.contains('print-lead'), linkInside: link ? inside(link) : null, allInside: [...(b.closest('article') ?? b).querySelectorAll('h2, h3, p, li, a')].every(inside) };
        });
        expect(geo.lead, 'data-print-block은 .print-lead에 그대로').toBe(true);
        expect(geo.allInside).toBe(true);
        if (id.startsWith('proj-')) expect(geo.linkInside, '상세 보기가 테두리 안').toBe(true);
      }
      const first = page.locator('#editor-sheet [data-print-block="proj-sample-policy-rag"]');
      await expect(first.locator('h2')).toHaveText('대표 프로젝트');
    });
  }

  for (const width of [1120, 1280]) {
    test(`D1-05 ${width}px: 두 열, 이동 버튼 없음, 선택하면 미리보기의 선택 묶음이 보이고 표시된다`, async ({ page, sites }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(await sites('editor-layout'));
      await openEditor(page);
      await expect(page.locator('#view-selected')).toBeHidden();
      await expect(page.locator('#back-to-tools')).toBeHidden();
      const [tools, preview] = await Promise.all(['.editor-controls', '.preview-region'].map((s) => page.locator(s).boundingBox()));
      expect(tools.x + tools.width).toBeLessThan(preview.x);
      expect(Math.abs(tools.y - preview.y)).toBeLessThan(40);
      await page.locator('#print-block-select').selectOption('section-certifications');
      const block = page.locator('#editor-sheet [data-print-block="section-certifications"]');
      await expect(block).toBeInViewport();
      await expect(block).toHaveAttribute('data-selected', 'true');
      expect(await outlined(page), '섹션 블록은 블록 자체가 선택 항목').toEqual([{ block: 'section-certifications', tag: 'DIV' }]);
      await expect(page.locator('#editor-sheet [data-selected="true"]')).toHaveCount(1);
      await expect(page.locator('.editor-controls')).toBeInViewport();
    });
  }

  test('캡처(증거, CAPTURE_EVIDENCE=1일 때만 저장): 360·768·1120·1280', async ({ page, sites }) => {
    test.skip(!process.env.CAPTURE_EVIDENCE, '증거 캡처 실행에서만');
    const dir = path.resolve(process.env.CAPTURE_EVIDENCE);
    mkdirSync(dir, { recursive: true });
    for (const [width, height] of [[360, 800], [768, 900], [1120, 900], [1280, 900]]) {
      await page.setViewportSize({ width, height });
      await page.goto(await sites('editor-layout'));
      await page.evaluate((k) => localStorage.removeItem(k), 'resume-print-layout:v1:/blueseo-resume/');
      await openEditor(page);
      await page.locator('#print-block-select').selectOption(LONG);
      await page.locator('#page-break').check();
      for (let i = 0; i < 4; i += 1) await page.locator('#space-plus').click();
      await page.locator('#save-layout').click();
      await page.screenshot({ path: path.join(dir, `${width}-editor-saved-break.png`) });
      if (width < 1120) {
        await page.locator('#view-selected').click();
        await page.screenshot({ path: path.join(dir, `${width}-editor-preview-jump.png`) });
      }
      if (width === 360 || width === 1120) {
        for (const id of ['proj-sample-policy-rag', 'proj-sample-support-triage']) {
          await page.locator('#print-block-select').selectOption(id);
          await page.locator(`#editor-sheet [data-print-block="${id}"]`).evaluate((b) => b.closest('article').scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: path.join(dir, `${width}-d201-${id}.png`) });
        }
      }
    }
  });
});
