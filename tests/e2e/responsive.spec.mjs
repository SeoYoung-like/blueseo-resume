// T012: 홈 반응형(FR-060·061, US1 AS2, SC-002). T015·T017에서 목록·상세·자기소개서를 PAGES에 더한다.
// 기준값: design-system.md(D1) — 640px 이하 날짜는 제목 위, 641px 이상 7rem 날짜 열 + 16px 간격,
// 메뉴 2줄 이내, :focus-visible 2px 실선 포커스 링.
import { test, expect } from './support/site.mjs';

const WIDTHS = [360, 768, 1280];
// T051: 목록·상세(긴 링크·표·코드 fixture), T017: 자기소개서. site는 tests/fixtures/sites 이름(기본 default).
const PAGES = [
  { name: '홈', path: '' },
  { name: '프로젝트 목록', path: 'projects/' },
  { name: '프로젝트 목록(선택 필드·썸네일)', path: 'projects/', site: 'project-full' },
  { name: '프로젝트 상세', path: 'projects/sample-policy-rag/', site: 'editor-layout' },
  { name: '프로젝트 상세(긴 링크·표·코드)', path: 'projects/fx-full-project/', site: 'project-full' },
  { name: '자기소개서', path: 'about/' },
  { name: '학습기록', path: 'study/' },
];

// 배치 비교용 측정(QA Q-001): 본문 글꼴 로드를 기다린 뒤 같은 브라우저 평가 안에서 여러 박스를 한 번에 읽는다.
// 따로 읽으면 글꼴 교체(font-display: swap) 전후의 좌표가 섞여 실제 배치와 다른 비교가 된다.
async function measureAfterFonts(page, rootSelector, selectors) {
  return page.evaluate(async ([root, sels]) => {
    await document.fonts.load('16px "Pretendard Variable"');
    await document.fonts.ready;
    const scope = document.querySelector(root);
    const rect = (sel) => {
      const el = scope && scope.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return {
      fontLoaded: document.fonts.check('16px "Pretendard Variable"'),
      boxes: Object.fromEntries(sels.map((sel) => [sel, rect(sel)])),
    };
  }, [rootSelector, selectors]);
}

for (const width of WIDTHS) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const { name, path, site } of PAGES) {
      test(`${name}: 가로 넘침 없음, 메뉴 네 항목 2줄 이내`, async ({ page, sites }) => {
        await page.goto((await sites(site)) + path);
        const { scrollWidth, clientWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(scrollWidth, `scrollWidth ${scrollWidth} > clientWidth ${clientWidth}`).toBeLessThanOrEqual(clientWidth);
        const links = page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link');
        await expect(links).toHaveCount(4);
        const rows = new Set(await links.evaluateAll((as) => as.map((a) => Math.round(a.getBoundingClientRect().top))));
        expect(rows.size, `메뉴 줄 수(박스 y 종류) ${[...rows]}`).toBeLessThanOrEqual(2);
      });
    }

    test('홈: 경력 날짜는 640px 이하에서 제목 위, 초과에서 왼쪽 날짜 열', async ({ page, sites }) => {
      await page.goto(await sites());
      const { fontLoaded, boxes } = await measureAfterFonts(page, 'main#resume article .work-heading', ['.date', 'h3']);
      expect(fontLoaded, '본문 글꼴 로드 후 측정').toBe(true);
      const { '.date': date, h3: title } = boxes;
      expect(date && title).toBeTruthy();
      if (width <= 640) {
        expect(date.y + date.height, '날짜 아래끝 ≤ 제목 위끝').toBeLessThanOrEqual(title.y + 1);
        expect(Math.abs(date.x - title.x), '날짜와 제목 왼쪽 정렬').toBeLessThanOrEqual(1);
      } else {
        expect(date.x + date.width, '날짜 열 오른쪽끝 ≤ 제목 왼쪽끝').toBeLessThanOrEqual(title.x + 1);
        expect(title.x - date.x, '7rem 날짜 열 + 16px 간격').toBeCloseTo(7 * 16 + 16, 0);
        expect(Math.abs(date.y - title.y), '날짜와 제목이 같은 줄에서 시작').toBeLessThanOrEqual(8);
      }
    });

    test('F-001 home-edge: 날짜가 없어도 제목·역할·첫 본문이 본문 열에 있다', async ({ page, sites }) => {
      await page.goto(await sites('home-edge'));
      const article = page.locator('main#resume article').first();
      await expect(article.locator('.date')).toHaveCount(0);
      const sels = ['.print-lead', 'h3', '.work-role', '.work-body'];
      const { fontLoaded, boxes } = await measureAfterFonts(page, 'main#resume article', sels);
      expect(fontLoaded, '본문 글꼴 로드 후 측정').toBe(true);
      const [base, title, role, body] = sels.map((sel) => boxes[sel].x);
      const column = width > 640 ? 7 * 16 + 16 : 0;
      expect(title - base, '제목이 본문 열').toBeCloseTo(column, 0);
      expect(role - base, '역할이 본문 열').toBeCloseTo(column, 0);
      expect(body - base, '첫 본문이 본문 열').toBeCloseTo(column, 0);
    });

    test('T051 project-full 상세: 표는 자체 스크롤 영역 안에서 열이 무너지지 않고(셀 폭 ≥ 8rem) 코드는 영역 안에서만 넓다', async ({ page, sites }) => {
      await page.goto((await sites('project-full')) + 'projects/fx-full-project/');
      const m = await page.evaluate(async () => {
        await document.fonts.load('16px "Pretendard Variable"');
        await document.fonts.ready;
        const box = (el) => el.getBoundingClientRect();
        const main = box(document.querySelector('main'));
        const scrolls = [...document.querySelectorAll('main .scroll-box')].map((el) => ({ kind: el.classList[1], right: box(el).right, inner: el.scrollWidth, outer: el.clientWidth }));
        const cells = [...document.querySelectorAll('main .table-box :is(th, td)')].map((el) => box(el).width);
        return { mainRight: main.right, scrolls, minCell: Math.min(...cells) };
      });
      expect(m.scrolls.map((s) => s.kind), '표 2(Markdown·속성 있는 HTML), 코드 2').toEqual(['table-box', 'table-box', 'code-box', 'code-box']);
      for (const s of m.scrolls) expect(s.right, '스크롤 영역이 본문 열 안').toBeLessThanOrEqual(m.mainRight + 1);
      // 360px: 긴 표·코드는 각 영역 자체에서 넘친다(내부 폭 > 영역 폭, 영역 안에서 가로 스크롤)
      if (width === 360) for (const s of m.scrolls) expect(s.inner, `${s.kind} 내부 ${s.inner}px > 영역 ${s.outer}px`).toBeGreaterThan(s.outer);
      expect(m.minCell, `가장 좁은 표 셀 ${m.minCell}px`).toBeGreaterThanOrEqual(8 * 16);
    });

    test('제목은 단어 중간에서 줄을 바꾸지 않는다', async ({ page, sites }) => {
      for (const path of ['', 'projects/', 'projects/sample-support-triage/', 'about/']) {
        await page.goto((await sites('editor-layout')) + path);
        const split = await page.evaluate(async () => {
          await document.fonts.load('16px "Pretendard Variable"');
          await document.fonts.ready;
          const found = [];
          for (const heading of document.querySelectorAll('main :is(h1, h2, h3)')) {
            const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              for (const { 0: word, index } of walker.currentNode.data.matchAll(/[^\s·]+/g)) { // 가운뎃점 뒤에서는 나눌 수 있다
                const range = document.createRange();
                range.setStart(walker.currentNode, index);
                range.setEnd(walker.currentNode, index + word.length);
                if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) found.push(word);
              }
            }
          }
          return found;
        });
        expect(split, `${path || '홈'}: 두 줄로 나뉜 단어`).toEqual([]);
      }
    });

    test('홈: 키보드 포커스 링이 보인다(:focus-visible outline 폭 > 0)', async ({ page, sites }) => {
      await page.goto(await sites());
      const ring = (loc) => loc.evaluate((el) => {
        const s = getComputedStyle(el);
        return { visible: el.matches(':focus-visible'), style: s.outlineStyle, width: parseFloat(s.outlineWidth), color: s.outlineColor };
      });
      const nav = page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link');
      const printButton = page.getByRole('button', { name: '인쇄 / PDF 저장' });
      const themeButton = page.getByRole('button', { name: '다크 모드' });
      // 메뉴 첫 항목은 Tab 한 번, 오른쪽 아래 도구(인쇄·다크 모드)는 문서 끝쪽이라 Tab을 눌러 도달한다.
      for (const [presses, target] of [[1, nav.first()], [-1, printButton], [-1, themeButton]]) {
        if (presses < 0) {
          for (let i = 0; i < 80 && !(await target.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press('Tab');
        } else {
          for (let i = 0; i < presses; i += 1) await page.keyboard.press('Tab');
        }
        await expect(target).toBeFocused();
        const r = await ring(target);
        expect(r.visible).toBe(true);
        expect(r.style).toBe('solid');
        expect(r.width).toBeGreaterThan(0);
        expect(r.color).toBe('rgb(29, 78, 216)');
      }
    });
  });
}
