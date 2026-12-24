// T017: 자기소개서 E2E(FR-001·002·007·011, US3 AS1·2). 세 폭 넘침·메뉴 줄 수는 responsive.spec.mjs PAGES에 포함.
// 기대값은 빌드에 쓴 원고 사본의 about.md(front matter title, 본문 ## 제목·문단)에서 읽는다.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test, expect, sourceDir } from './support/site.mjs';

function readAbout() {
  const text = readFileSync(path.join(sourceDir(), 'about.md'), 'utf8').replace(/\r\n/g, '\n');
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, '');
  const title = /^title:\s*"?(.*?)"?\s*$/m.exec(text)[1];
  const headings = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  const paragraphs = body.split(/\n{2,}/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  return { title, headings, paragraphs };
}

test.describe('자기소개서', () => {
  test('직접 진입 200, 메뉴는 자기소개서만 aria-current="page"', async ({ page, sites }) => {
    const res = await page.goto(`${await sites()}about/`);
    expect(res.status()).toBe(200);
    const nav = page.getByRole('navigation', { name: '주 메뉴' });
    await expect(nav.getByRole('link')).toHaveText(['이력서', '프로젝트', '자기소개서', '학습기록']);
    await expect(nav.locator('[aria-current="page"]')).toHaveText('자기소개서');
    await expect(nav.locator('[aria-current]')).toHaveCount(1);
  });

  test('제목 H1 한 번과 원고의 h2 네 개가 순서대로 있다', async ({ page, sites }) => {
    await page.goto(`${await sites()}about/`);
    const about = readAbout();
    expect(about.headings).toHaveLength(4);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(about.title);
    await expect(page.locator('main h2')).toHaveText(about.headings);
  });

  test('특성화: 예시 문단은 원고 그대로 (더미)로 시작하는 텍스트다', async ({ page, sites }) => {
    await page.goto(`${await sites()}about/`);
    const { paragraphs } = readAbout();
    await expect(page.locator('main p')).toHaveText(paragraphs);
    for (const p of paragraphs) expect(p.startsWith('(더미)')).toBe(true);
  });

  test.describe('1280px', () => {
    test.use({ viewport: { width: 1280, height: 900 } });
    test('본문 최대폭이 40rem(640px) 이하다', async ({ page, sites }) => {
      await page.goto(`${await sites()}about/`);
      const width = await page.locator('main').evaluate((el) => el.getBoundingClientRect().width);
      expect(width, `main 폭 ${width}px`).toBeLessThanOrEqual(40 * 16);
    });
  });
});
