// 인쇄 편집기 E2E 공통 도우미(T032·T034·T049·T036).
import { expect } from '@playwright/test';

export const KEY = 'resume-print-layout:v1:/blueseo-resume/';
export const MM = 96 / 25.4;
export const squash = (s) => s.replace(/\s+/g, '');

export async function openEditor(page) {
  const open = page.locator('#open-editor');
  await expect(open).toBeVisible();
  await open.click();
  await expect(page.locator('#print-editor')).toHaveJSProperty('open', true);
  await expect(page.locator('#editor-sheet [data-print-block]').first()).toBeVisible();
}

/** 미리보기 복사본에서 각 블록 제목 줄(첫 제목 요소, 없으면 첫 글자 요소)의 종이 기준 세로 위치(mm). 확대 배율을 되돌린다. */
export const titleTops = (page) => page.evaluate((mmPx) => {
  const sheet = document.querySelector('#editor-sheet');
  const rect = sheet.getBoundingClientRect();
  const scale = rect.width / sheet.offsetWidth;
  return Object.fromEntries([...sheet.querySelectorAll('[data-print-block]')].map((block) => {
    const line = block.querySelector('h1, h3') ?? block.querySelector('h2, p');
    return [block.dataset.printBlock, (line.getBoundingClientRect().top - rect.top) / scale / mmPx];
  }));
}, MM);
