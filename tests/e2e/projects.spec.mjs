// T015: 프로젝트 목록·상세 E2E(FR-001·002·005·006·010, US2 AS1~4, SC-004). 세 폭 반응형은 responsive.spec.mjs(T051).
// 기대값은 원고(docs/_data/resume.yml, docs/projects/*.md, fixture 덮어쓰기)에서 읽는다.
import { test, expect, readResume, readProjects, expectedTitle } from './support/site.mjs';

const PREFIX_FIXTURES = [['sample-no-prefix', 1], ['sample-with-prefix', 1], ['real-project', 0]];
const countDummy = (text) => text.split('(더미)').length - 1;

async function openList(page, sites, name = 'default') {
  await page.goto(`${await sites(name)}projects/`);
}

async function openDetail(page, sites, name, project) {
  // 직접 진입: 사이트 기본 URL + permalink(앞 / 제거)
  await page.goto(await sites(name) + project.permalink.replace(/^\//, ''));
}

test.describe('프로젝트 목록', () => {
  test('카드 수·순서가 featured_project_ids이고 카드마다 제목·요약·상세 링크가 있다', async ({ page, sites }) => {
    await openList(page, sites);
    const { featured_project_ids: ids = [] } = readResume();
    const projects = readProjects();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('프로젝트');
    const cards = page.locator('main .project-card');
    await expect(cards).toHaveCount(ids.length);
    await expect(cards.getByRole('heading', { level: 2 })).toHaveText(ids.map((id) => expectedTitle(projects.get(id))));
    await expect(cards.locator(':scope > p')).toHaveText(ids.map((id) => projects.get(id).summary));
    // T053: 상세로 가는 링크는 제목(h2) 링크 하나다(별도 '상세 보기' 링크 없음, planning/08).
    const links = cards.locator('h2 a.project-destination');
    expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href'))))
      .toEqual(ids.map((id) => `/blueseo-resume${projects.get(id).permalink}`));
    await expect(page.locator('main .empty')).toHaveCount(ids.length === 0 ? 1 : 0);
  });

  test('메뉴는 프로젝트만 aria-current="page"다', async ({ page, sites }) => {
    await openList(page, sites);
    const nav = page.getByRole('navigation', { name: '주 메뉴' });
    await expect(nav.locator('[aria-current="page"]')).toHaveText('프로젝트');
    await expect(nav.locator('[aria-current]')).toHaveCount(1);
  });

  test('projects-empty: 대표 ID가 비면 빈 상태 문구만 보인다', async ({ page, sites }) => {
    await openList(page, sites, 'projects-empty');
    await expect(page.locator('main .project-card')).toHaveCount(0);
    await expect(page.locator('main .empty')).toHaveText('등록된 프로젝트가 없습니다.');
  });

  test('project-full: 카드는 썸네일 → 제목 → 기간·역할·팀 → 요약 → 외부 링크 → 미리보기 원본 순이고 값이 있는 행만 있다', async ({ page, sites }) => {
    await openList(page, sites, 'project-full');
    const [fullId, plainId] = readResume('project-full').featured_project_ids;
    const projects = readProjects('project-full');
    const full = projects.get(fullId);
    const card = page.locator('main .project-card').first();
    const parts = await card.evaluate((el) => [...el.children].map((c) => c.tagName.toLowerCase() + (c.className ? `.${c.className.split(' ')[0]}` : '')));
    expect(parts).toEqual(['figure', 'h2', 'dl.project-card-fields', 'p', 'div.project-links', 'template']);
    await expect(card.locator('img')).toHaveAttribute('src', `/blueseo-resume${full.thumbnail}`);
    await expect(card.locator('img')).toHaveAttribute('alt', full.thumbnail_alt);
    await expect(card.locator('dl dt')).toHaveText(['기간', '역할', '팀']);
    await expect(card.locator('dl dd')).toHaveText([full.period, full.role, full.team]);
    // 외부 링크: 실제 값은 링크(rel=noopener), (더미) 값은 일반 텍스트
    const github = card.locator('.project-links a');
    await expect(github).toHaveCount(1);
    await expect(github).toHaveAttribute('href', full.links.github);
    await expect(github).toHaveAttribute('rel', /noopener/);
    await expect(card.locator('.project-links')).toContainText(full.links.demo);
    // 선택 필드가 없는 기본 원고 카드: 썸네일·필드·링크 슬롯 없음
    const plain = page.locator('main .project-card').nth(1);
    await expect(plain.locator('h2')).toHaveText(expectedTitle(projects.get(plainId)));
    await expect(plain.locator('figure, dl, .project-links')).toHaveCount(0);
  });

  for (const [fixture, count] of PREFIX_FIXTURES) {
    test(`${fixture}: 목록 카드 제목의 (더미) 접두사가 ${count}회다`, async ({ page, sites }) => {
      await openList(page, sites, fixture);
      const p = readProjects(fixture).get(readResume(fixture).featured_project_ids[0]);
      const title = page.locator('main .project-card h2');
      await expect(title).toHaveText(expectedTitle(p));
      expect(countDummy(await title.textContent())).toBe(count);
    });
  }
});

test.describe('프로젝트 상세', () => {
  test('fixture 상세 직접 진입: 프로젝트 메뉴 활성, 제목 H1 한 번, 요약·메타·본문 순', async ({ page, sites }) => {
    const projects = readProjects('editor-layout');
    for (const id of readResume('editor-layout').featured_project_ids) {
      const p = projects.get(id);
      const res = await page.goto(await sites('editor-layout') + p.permalink.replace(/^\//, ''));
      expect(res.status()).toBe(200);
      const nav = page.getByRole('navigation', { name: '주 메뉴' });
      await expect(nav.locator('[aria-current="page"]')).toHaveText('프로젝트');
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveText(expectedTitle(p));
      await expect(page.locator('main .lede')).toHaveText(p.summary);
      await expect(page.locator('main .project-metadata dt')).toHaveText(['기술 스택', 'LLM 주제']);
      await expect(page.locator('main .project-metadata dd')).toHaveText([p.stack.join(', '), p.llm_topics.join(', ')]);
      await expect(page.locator('main .project-links, main figure')).toHaveCount(0);
      await expect(page.locator('main h2').first()).toHaveText('문제');
      await expect(page.getByRole('link', { name: /프로젝트 목록으로 돌아가기/ })).toHaveAttribute('href', '/blueseo-resume/projects/');
      await expect(page).toHaveTitle(new RegExp(`^${expectedTitle(p).replace(/[()]/g, '\\$&')}`));
    }
  });

  test('project-full 상세: 메타 행 순서, 외부 링크, 이미지·설명, 표·코드는 키보드 포커스 가능한 스크롤 영역', async ({ page, sites }) => {
    const full = readProjects('project-full').get('fx-full-project');
    await openDetail(page, sites, 'project-full', full);
    await expect(page.locator('main .project-metadata dt')).toHaveText(['기간', '역할', '팀', '기술 스택', 'LLM 주제']);
    await expect(page.locator('main .project-metadata dd')).toHaveText([full.period, full.role, full.team, full.stack.join(', '), full.llm_topics.join(', ')]);
    const header = page.locator('main .project-header');
    const order = await header.evaluate((el) => [...el.children].map((c) => c.tagName.toLowerCase() + (c.className ? `.${c.className.split(' ')[0]}` : '')));
    expect(order).toEqual(['a.inline-link', 'h1.page-title', 'p.lede', 'dl.project-metadata', 'div.project-links', 'figure.project-figure']);
    await expect(header.locator('.project-links a')).toHaveAttribute('href', full.links.github);
    await expect(header.locator('figure img')).toHaveAttribute('src', `/blueseo-resume${full.thumbnail}`);
    await expect(header.locator('figure img')).toHaveAttribute('alt', full.thumbnail_alt);
    await expect(header.locator('figure figcaption')).toHaveText(full.thumbnail_caption);
    // Markdown 표 + 속성 있는 HTML 표(class·summary), Markdown 코드 블록 2개(js·html 리터럴)
    for (const [inner, label, count] of [['table', '표', 2], ['pre', '코드', 2]]) {
      const box = page.locator(`main .scroll-box:has(> ${inner})`);
      await expect(box).toHaveCount(count);
      for (let i = 0; i < count; i += 1) {
        await expect(box.nth(i)).toHaveAttribute('tabindex', '0');
        await expect(box.nth(i)).toHaveAttribute('role', 'region');
        await expect(box.nth(i)).toHaveAttribute('aria-label', label);
      }
    }
    // 모든 표·코드의 부모가 해당 스크롤 영역이고, 영역은 각각 표·코드 하나만 감싼다(속성 있는 표 포함)
    const parents = await page.locator('main :is(table, pre)').evaluateAll((els) => els.map((el) => `${el.tagName.toLowerCase()}<${el.parentElement.className}:${el.parentElement.children.length}`));
    expect(parents).toEqual(['table<scroll-box table-box:1', 'table<scroll-box table-box:1', 'pre<scroll-box code-box:1', 'pre<scroll-box code-box:1']);
    await expect(page.locator('main table.data-table')).toHaveAttribute('summary', 'fixture');
    await expect(page.locator('main table-of-contents#fixture-toc')).toHaveCount(1);
    await expect(page.locator('main .scroll-box table-of-contents')).toHaveCount(0);
    // 이스케이프된 표 태그 리터럴(인라인 코드·코드 블록)은 그대로 글자다
    await expect(page.locator('main p code', { hasText: '<table class="x">' })).toHaveCount(1);
    await expect(page.locator('main pre code').first()).toContainText('<table class="x"><tr><td>');
    await expect(page.locator('main code').first()).toHaveText('Recall@5');
  });

  test('project-full 상세: 원본 HTML의 div 여닫음이 짝을 이룬다(표 래퍼가 닫는 태그를 더하지 않음)', async ({ page, sites }) => {
    const full = readProjects('project-full').get('fx-full-project');
    const res = await page.request.get(await sites('project-full') + full.permalink.replace(/^\//, ''));
    const html = await res.text();
    const opens = html.match(/<div[\s>]/g).length;
    const closes = html.match(/<\/div>/g).length;
    expect(closes, `<div ${opens}개, </div> ${closes}개`).toBe(opens);
    expect(html.match(/<div class="scroll-box table-box"[^>]*><table[\s>]/g)).toHaveLength(2);
    expect(html.match(/<\/table><\/div>/g)).toHaveLength(2);
  });

  test('project-edge: 공백뿐인 thumbnail은 이미지·설명을 생략하고, thumbnail_alt가 없으면 장식용 빈 alt다', async ({ page, sites }) => {
    const projects = readProjects('project-edge');
    await openList(page, sites, 'project-edge');
    const cards = page.locator('article.project-card');
    await expect(cards.locator('h2')).toHaveText(['fx-blank-thumb', 'fx-deco-thumb', 'fx-dummy-thumb'].map((id) => projects.get(id).title));
    await expect(cards.nth(0).locator('figure, img')).toHaveCount(0);
    await expect(cards.nth(1).locator('img')).toHaveAttribute('alt', '');
    await openDetail(page, sites, 'project-edge', projects.get('fx-blank-thumb'));
    await expect(page.locator('main figure, main img, main figcaption')).toHaveCount(0);
    await openDetail(page, sites, 'project-edge', projects.get('fx-deco-thumb'));
    await expect(page.locator('main figure img')).toHaveAttribute('alt', '');
    await expect(page.locator('main figcaption')).toHaveCount(0);
  });

  test('project-edge: (더미) 썸네일은 이미지를 만들지 않고, 빈 필드와 빈 목록 항목은 보이지 않는다', async ({ page, sites }) => {
    const dummy = readProjects('project-edge').get('fx-dummy-thumb');
    await openList(page, sites, 'project-edge');
    await expect(page.locator('article.project-card').nth(2).locator('figure, img, dl')).toHaveCount(0);
    // 미리보기 원본(<template>)에도 깨진 이미지가 들어가지 않는다
    const preview = await page.locator('article.project-card').nth(2).locator('template').evaluate((t) => t.innerHTML);
    expect(preview).not.toContain('<img');
    await openDetail(page, sites, 'project-edge', dummy);
    await expect(page.locator('main figure, main img, main figcaption')).toHaveCount(0);
    await expect(page.locator('main .project-metadata dt')).toHaveText(['기술 스택']);
    await expect(page.locator('main .project-metadata dd')).toHaveText(['Java, Go']);
  });

  test('project-preview: 좁은 화면에서도 필드 값이 낱말 가운데에서 줄바꿈되지 않는다', async ({ page, sites }) => {
    await openDetail(page, sites, 'project-preview', readProjects('project-preview').get('fx-pv-long'));
    await page.evaluate(() => document.fonts.ready);
    for (let width = 320; width <= 480; width += 32) {
      await page.setViewportSize({ width, height: 800 });
      // 공백으로 나눈 낱말 하나가 두 줄 이상에 걸치면 모은다
      const split = await page.locator('main .project-metadata dd').evaluateAll((els) => els.flatMap((el) => [...el.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .flatMap((node) => [...node.data.matchAll(/\S+/g)].filter((word) => {
          const range = document.createRange();
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          return range.getClientRects().length > 1;
        }).map((word) => word[0]))));
      expect(split, `${width}px`).toEqual([]);
    }
  });

  for (const [fixture, count] of PREFIX_FIXTURES) {
    test(`${fixture}: 상세 직접 진입 제목의 (더미) 접두사가 ${count}회이고 H1은 하나다`, async ({ page, sites }) => {
      const p = readProjects(fixture).get(readResume(fixture).featured_project_ids[0]);
      await openDetail(page, sites, fixture, p);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveText(expectedTitle(p));
      expect(countDummy(await page.locator('h1').textContent())).toBe(count);
      await expect(page.getByRole('navigation', { name: '주 메뉴' }).locator('[aria-current="page"]')).toHaveText('프로젝트');
    });
  }
});
