// T010: 이력서 홈 구조 E2E(FR-002·004·005·010·011·012·031, US1 AS1·3·4, US2 AS2, SC-004).
// 기대값은 원고(docs/_data/resume.yml, docs/projects/*.md, fixture 덮어쓰기)에서 읽는다.
import {
  test, expect, readResume, readProjects, expectedTitle, expectedBlockIds,
} from './support/site.mjs';

const CONTACT_KEYS = ['email', 'github_url', 'blog_url', 'linkedin_url'];

async function openHome(page, sites, name = 'default') {
  const url = await sites(name);
  const res = await page.goto(url);
  return res;
}

test.describe('홈 기본 빌드', () => {
  test('(h) 메뉴는 이력서 → 프로젝트 → 자기소개서 → 학습기록 순서이고 이력서만 aria-current="page"다', async ({ page, sites }) => {
    await openHome(page, sites);
    const nav = page.getByRole('navigation', { name: '주 메뉴' });
    const links = nav.getByRole('link');
    await expect(links).toHaveText(['이력서', '프로젝트', '자기소개서', '학습기록']);
    await expect(links.nth(0)).toHaveAttribute('aria-current', 'page');
    await expect(nav.locator('[aria-current]')).toHaveCount(1);
    const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual(['/blueseo-resume/', '/blueseo-resume/projects/', '/blueseo-resume/about/', '/blueseo-resume/study/']);
  });

  test('(a) 읽는 순서: 메뉴 → 이름 → 연락처 → 소개 → 경력 → 대표 프로젝트 → 기술·활동·학력·자격', async ({ page, sites }) => {
    await openHome(page, sites);
    const resume = readResume();
    const ordered = [
      page.getByRole('navigation', { name: '주 메뉴' }),
      page.getByRole('heading', { level: 1, name: resume.profile.name }),
      page.locator('main#resume ul.contact'),
      page.getByRole('heading', { level: 2, name: '소개' }),
      page.getByRole('heading', { level: 2, name: '경력' }),
      ...((resume.featured_project_ids ?? []).length > 0 ? [page.getByRole('heading', { level: 2, name: '대표 프로젝트' })] : []),
      page.getByRole('heading', { level: 2, name: '기술' }),
      page.getByRole('heading', { level: 2, name: '활동' }),
      page.getByRole('heading', { level: 2, name: '학력' }),
      page.getByRole('heading', { level: 2, name: '자격' }),
    ];
    for (const loc of ordered) await expect(loc).toHaveCount(1);
    const handles = await Promise.all(ordered.map((loc) => loc.elementHandle()));
    const following = await page.evaluate((els) => els.slice(1).map((el, i) =>
      Boolean(els[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)), handles);
    expect(following).toEqual(new Array(ordered.length - 1).fill(true));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(resume.profile.name);
    await expect(page.locator('main#resume .profile .title')).toHaveText(resume.profile.title);
    await expect(page.locator('[data-print-block="summary"] p')).toHaveText(resume.profile.summary);
  });

  test('(b) (더미) 연락처 4개는 원고 글자 그대로의 일반 텍스트이고 링크가 아니다', async ({ page, sites }) => {
    await openHome(page, sites, 'editor-layout');
    const contact = readResume('editor-layout').profile.contact;
    const items = page.locator('main#resume ul.contact > li');
    await expect(items).toHaveText(CONTACT_KEYS.map((k) => contact[k]));
    for (const k of CONTACT_KEYS) expect(contact[k].startsWith('(더미)')).toBe(true);
    await expect(page.locator('main#resume ul.contact a')).toHaveCount(0);
  });

  test('(e) 대표 프로젝트 제목·요약은 프로젝트 Markdown에서, 순서는 featured_project_ids에서 온다', async ({ page, sites }) => {
    await openHome(page, sites);
    const resume = readResume();
    const projects = readProjects();
    const ids = resume.featured_project_ids ?? [];
    const rows = page.locator('#featured .project-row');
    await expect(rows).toHaveCount(ids.length);
    await expect(rows.locator('h3')).toHaveText(ids.map((id) => expectedTitle(projects.get(id))));
    await expect(rows.locator('.print-lead > p:last-child')).toHaveText(ids.map((id) => projects.get(id).summary));
    // T053: 상세로 가는 링크는 제목 링크 하나다(별도 '상세 보기' 링크 없음, planning/08).
    const hrefs = await rows.locator('h3 a.project-destination').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual(ids.map((id) => `/blueseo-resume${projects.get(id).permalink}`));
  });

  test('(g) main#resume의 data-print-block 목록이 data-model §3 ID와 같고 고유하다', async ({ page, sites }) => {
    await openHome(page, sites);
    const resume = readResume();
    const ids = await page.locator('main#resume [data-print-block]').evaluateAll((els) => els.map((e) => e.dataset.printBlock));
    expect(ids).toEqual(expectedBlockIds(resume, readProjects()));
    expect(new Set(ids).size).toBe(ids.length);
    // 인쇄 블록 자체가 .print-lead다(D2 T011)
    await expect(page.locator('main#resume [data-print-block]:not(.print-lead)')).toHaveCount(0);
  });

  test('D2: 첫 경력의 .print-lead 하나에 섹션 제목·날짜·직함·첫 기여가 들어가고 나머지 본문은 밖에 있다', async ({ page, sites }) => {
    await openHome(page, sites);
    const [first, ...rest] = readResume().experience;
    const lead = page.locator(`[data-print-block="exp-${first.id}"]`);
    await expect(lead.getByRole('heading', { level: 2 })).toHaveText('경력');
    await expect(lead.locator('.date')).toHaveText(first.period);
    await expect(lead.getByRole('heading', { level: 3 })).toHaveText(first.context);
    await expect(lead.locator('li')).toHaveText([first.contributions[0]]);
    const article = lead.locator('xpath=..');
    await expect(article.locator('li')).toHaveText(first.contributions);
    for (const r of first.results ?? []) await expect(article).toContainText(r);
    await expect(article).toContainText((first.technologies ?? []).join(', '));
    for (const e of rest) await expect(page.locator(`[data-print-block="exp-${e.id}"] h2`)).toHaveCount(0);
    await expect(lead).toHaveAttribute('data-block-label', `${first.context} · ${first.role}`);
  });

  test('D2: 첫 대표 프로젝트의 .print-lead에 섹션 제목·제목·요약이 있고 다음 항목에는 섹션 제목이 없다', async ({ page, sites }) => {
    await openHome(page, sites);
    const [firstId, ...restIds] = readResume().featured_project_ids ?? [];
    if (!firstId) {
      await expect(page.locator('[data-print-block^="proj-"]')).toHaveCount(0);
      return;
    }
    const p = readProjects().get(firstId);
    const lead = page.locator(`[data-print-block="proj-${firstId}"]`);
    await expect(lead.getByRole('heading', { level: 2 })).toHaveText('대표 프로젝트');
    await expect(lead.getByRole('heading', { level: 3 })).toHaveText(expectedTitle(p));
    await expect(lead.locator('p').last()).toHaveText(p.summary);
    await expect(lead).toHaveAttribute('data-block-label', expectedTitle(p));
    // T053: 제목(h3)이 상세로 가는 링크이고 .print-lead 안에 있다. 그 밖의 링크는 없다.
    await expect(lead.getByRole('link')).toHaveCount(1);
    await expect(lead.locator('h3 > a.project-destination')).toHaveCount(1);
    for (const id of restIds) await expect(page.locator(`[data-print-block="proj-${id}"] h2`)).toHaveCount(0);
  });

  test('화면 전용 도구: 인쇄·테마 버튼은 본문 밖 [data-screen-only]에 있고, 다운로드 링크·인쇄 편집기는 없다', async ({ page, sites }) => {
    await openHome(page, sites);
    const tools = page.locator('.floating-tools[data-screen-only]');
    await expect(tools).toHaveCount(1);
    await expect(tools.getByRole('button', { name: '인쇄 / PDF 저장' })).toBeVisible();
    await expect(tools.getByRole('button', { name: '다크 모드' })).toBeVisible();
    // 서빙한 HTML에서 인쇄 아이콘은 숨김이고, 스크립트가 있을 때만 보인다(JS 비활성은 resume-tools).
    const served = await (await page.request.get(page.url())).text();
    expect(served).toMatch(/<button[^>]*id="print-resume"[^>]*\shidden>/);
    await expect(page.locator('main#resume [data-screen-only]')).toHaveCount(0);
    await expect(page.locator('main#resume button, main#resume a[download]')).toHaveCount(0);
    await expect(page.locator('#open-editor, #print-editor, #print-output, #print-help, a[download]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: '기본 PDF 다운로드' })).toHaveCount(0);
    await expect(page.locator('[data-screen-only] [data-print-block]')).toHaveCount(0);
    await expect(page.locator('header[data-screen-only] nav')).toHaveCount(1);
  });
});

test.describe('홈 원고 fixture', () => {
  test('(c) resume-real: 실제 값 연락처는 mailto:·https 링크다', async ({ page, sites }) => {
    await openHome(page, sites, 'resume-real');
    const contact = readResume('resume-real').profile.contact;
    const links = page.locator('main#resume ul.contact a');
    await expect(links).toHaveCount(4);
    const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual([`mailto:${contact.email}`, contact.github_url, contact.blog_url, contact.linkedin_url]);
    await expect(links.first()).toHaveText(contact.email);
  });

  test('(d) no-activities: activities 키가 없으면 활동 섹션과 블록이 없고 다른 섹션은 남는다', async ({ page, sites }) => {
    await openHome(page, sites, 'no-activities');
    await expect(page.getByRole('heading', { level: 2, name: '활동' })).toHaveCount(0);
    await expect(page.locator('[data-print-block="section-activities"]')).toHaveCount(0);
    for (const name of ['기술', '학력', '자격']) await expect(page.getByRole('heading', { level: 2, name })).toHaveCount(1);
    const ids = await page.locator('main#resume [data-print-block]').evaluateAll((els) => els.map((e) => e.dataset.printBlock));
    expect(ids).toEqual(expectedBlockIds(readResume('no-activities'), readProjects('no-activities')));
  });

  for (const [fixture, count] of [['sample-no-prefix', 1], ['sample-with-prefix', 1], ['real-project', 0]]) {
    test(`(f) ${fixture}: 대표 프로젝트 제목의 (더미) 접두사가 ${count}회다`, async ({ page, sites }) => {
      await openHome(page, sites, fixture);
      const resume = readResume(fixture);
      const p = readProjects(fixture).get(resume.featured_project_ids[0]);
      const title = page.locator(`[data-print-block="proj-${p.id}"] h3`);
      await expect(title).toHaveText(expectedTitle(p));
      const text = await title.textContent();
      expect(text.split('(더미)').length - 1).toBe(count);
      if (count === 1) expect(text.startsWith('(더미) ')).toBe(true);
      await expect(page.locator(`[data-print-block="proj-${p.id}"]`)).toHaveAttribute('data-block-label', text);
    });
  }
});

// fix-003: 선택 필드 경계(home-edge fixture — 연락처 전부 빈 값·공백, 첫 경력 period·contributions 없음, results 2개)
test.describe('홈 경계 원고 fixture(home-edge)', () => {
  test('F-003: 빈 값·공백 연락처는 항목을 만들지 않고, 모두 비면 목록과 빈 Tab 지점이 없다', async ({ page, sites }) => {
    await openHome(page, sites, 'home-edge');
    await expect(page.locator('main#resume ul.contact')).toHaveCount(0);
    await expect(page.locator('main#resume a[href^="mailto:"]')).toHaveCount(0);
    const names = await page.locator('main#resume a').evaluateAll((as) => as.map((a) => (a.getAttribute('aria-label') ?? a.textContent).trim()));
    expect(names.every((n) => n.length > 0), `이름 없는 링크: ${JSON.stringify(names)}`).toBe(true);
    // Tab 순서: 메뉴 네 항목 다음 정지점은 이름 있는 링크다(빈 연락처 목록이 빈 Tab 지점을 만들지 않는다).
    for (let i = 0; i < 5; i += 1) await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => ({ inContact: !!document.activeElement.closest('ul.contact'), inNav: !!document.activeElement.closest('.site-nav'), name: (document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent).trim() }));
    expect(stop.inNav, '다섯 번째 Tab은 메뉴 밖').toBe(false);
    expect(stop.inContact).toBe(false);
    expect(stop.name.length).toBeGreaterThan(0);
  });

  test('F-002: 첫 경력에 기여가 없으면 첫 성과가 기존 ID의 .print-lead 안, 나머지 성과는 밖에 있다', async ({ page, sites }) => {
    await openHome(page, sites, 'home-edge');
    const [first] = readResume('home-edge').experience;
    expect(first.contributions).toBeUndefined();
    expect(first.period).toBeUndefined();
    const lead = page.locator(`[data-print-block="exp-${first.id}"]`);
    await expect(lead).toHaveCount(1);
    await expect(lead.getByRole('heading', { level: 2 })).toHaveText('경력');
    await expect(lead.getByRole('heading', { level: 3 })).toHaveText(first.context);
    await expect(lead.locator('.date')).toHaveCount(0);
    await expect(lead.locator('.work-first')).toHaveText(first.results[0]);
    await expect(lead).not.toContainText(first.results[1]);
    const article = lead.locator('xpath=..');
    const outside = article.locator(':scope > :not(.print-lead)');
    await expect(outside).toContainText(first.results[1]);
    await expect(outside).not.toContainText(first.results[0]);
    await expect(article.locator('li')).toHaveCount(0);
    await expect(article).toContainText(first.technologies.join(', '));
  });

  test('빈 목록 항목·빈 기간은 그리지 않고, 남는 값이 없는 구역은 제목도 없다', async ({ page, sites }) => {
    await openHome(page, sites, 'home-edge');
    const article = page.locator('[data-print-block="exp-blank-values"]').locator('xpath=..');
    await expect(article.locator('.date')).toHaveCount(0);
    await expect(article.locator('.work-first li')).toHaveText(['실제 기여 하나']);
    await expect(article.locator('li')).toHaveText(['실제 기여 하나', '실제 기여 둘']);
    await expect(article.locator('.work-notes > p')).toHaveText(['실제 성과', 'Java, Go']);
    await expect(page.locator('[data-print-block="section-skills"] p')).toHaveText('Python, PyQt, Selenium');
    await expect(page.locator('[data-print-block="section-activities"] p')).toHaveText(['(더미) 개발 스터디 참여']);
    await expect(page.locator('[data-print-block="section-education"], #education-title')).toHaveCount(0);
    const blank = await page.locator('main#resume :is(h2, h3, p, li)').evaluateAll((els) => els.filter((el) => !el.textContent.trim()).map((el) => el.outerHTML));
    expect(blank).toEqual([]);
  });

  test('project-edge: 대표 프로젝트의 빈 기간·역할은 줄도 가운뎃점도 만들지 않는다', async ({ page, sites }) => {
    await openHome(page, sites, 'project-edge');
    await expect(page.locator('[data-print-block="proj-fx-dummy-thumb"]')).toHaveCount(1);
    await expect(page.locator('[data-print-block="proj-fx-dummy-thumb"] .project-meta')).toHaveCount(0);
    await expect(page.locator('[data-print-block="proj-fx-deco-thumb"] .project-meta')).toHaveText('2024');
  });
});

