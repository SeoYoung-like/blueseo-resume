// T052: 네 메뉴(이력서 → 프로젝트 → 자기소개서 → 학습기록), 상세 메뉴 활성, 학습기록 빈 페이지(FR-001·002·003·008, US1·US2·US3).
// 접두사 /blueseo-resume/ 아래에서 직접 진입한다. 기대 메뉴 순서는 AGENTS.md와 design-system.md가 정한 값이다.
import { test, expect, readProjects } from './support/site.mjs';

const LABELS = ['이력서', '프로젝트', '자기소개서', '학습기록'];
const HREFS = ['/blueseo-resume/', '/blueseo-resume/projects/', '/blueseo-resume/about/', '/blueseo-resume/study/'];

// 프로젝트 상세는 공개 원고의 샘플 이름·개수에 기대지 않는다(샘플 교체·삭제가 유효한 원고 변경이다). 고정 시험 프로젝트를 가진
// editor-layout fixture로 연다(build-sites.sh가 공개 projects/*.md를 비우고 고정 프로젝트로 채운다). 메뉴·활성 표시는 원고와 무관한 레이아웃 계약이다.
const DETAIL_SITE = 'editor-layout';
const ROUTES = [
  { name: '이력서', path: '', active: '이력서' },
  { name: '프로젝트 목록', path: 'projects/', active: '프로젝트' },
  { name: '프로젝트 상세(직접 진입)', path: 'projects/sample-policy-rag/', active: '프로젝트', site: DETAIL_SITE },
  { name: '프로젝트 상세 둘째', path: 'projects/sample-support-triage/', active: '프로젝트', site: DETAIL_SITE },
  { name: '자기소개서', path: 'about/', active: '자기소개서' },
  { name: '학습기록', path: 'study/', active: '학습기록' },
];

for (const { name, path, active, site } of ROUTES) {
  test(`${name}: 직접 진입 200, 메뉴 네 항목과 baseurl 링크, ${active}만 aria-current="page"`, async ({ page, sites }) => {
    const res = await page.goto((await sites(site)) + path);
    expect(res.status()).toBe(200);
    const nav = page.getByRole('navigation', { name: '주 메뉴' });
    const links = nav.getByRole('link');
    await expect(links).toHaveText(LABELS);
    expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(HREFS);
    await expect(nav.locator('[aria-current]')).toHaveCount(1);
    await expect(nav.locator('[aria-current="page"]')).toHaveText(active);
  });
}

test('프로젝트 상세 둘은 프로젝트 원고의 permalink 그대로 열린다(메뉴 활성 근거가 되는 실제 상세)', async ({ page, sites }) => {
  const projects = readProjects(DETAIL_SITE);
  for (const id of ['sample-policy-rag', 'sample-support-triage']) {
    expect(projects.get(id).permalink).toBe(`/projects/${id}/`);
  }
  const res = await page.goto(`${await sites(DETAIL_SITE)}projects/sample-policy-rag/`);
  expect(res.status()).toBe(200);
});

test.describe('학습기록(/study/)', () => {
  test('제목과 빈 상태 문구만 있고 임의의 글·목록·링크를 만들지 않는다', async ({ page, sites }) => {
    await page.goto(`${await sites()}study/`);
    await expect(page).toHaveTitle(/^학습기록 · /);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('학습기록');
    await expect(page.locator('main')).toContainText('등록된 학습기록이 없습니다.');
    await expect(page.locator('main article, main ul, main ol, main a, main h2, main img')).toHaveCount(0);
  });

  test('이력서 전용 요소(구역 링크·인쇄 아이콘)가 없고 테마 버튼만 있다', async ({ page, sites }) => {
    await page.goto(`${await sites()}study/`);
    await expect(page.locator('.resume-toc')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '인쇄 / PDF 저장' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '다크 모드' })).toBeVisible();
  });

  test('접두사 없는 주소는 열리지 않는다(Pages 접두사 서빙 확인)', async ({ page, sites }) => {
    const base = new URL(await sites());
    const res = await page.request.get(`${base.origin}/study/`);
    expect(res.status()).toBe(404);
  });
});

test('이력서 메뉴 이름은 `홈(이력서)`가 아니다', async ({ page, sites }) => {
  await page.goto(await sites());
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  await expect(nav.getByRole('link', { name: '홈(이력서)' })).toHaveCount(0);
  await expect(page).toHaveTitle(/^이력서 · /);
});

test('메뉴 활성 표시는 A안: 현재 항목이 굵은 글자와 밑줄(색 #1746BB), 일반 항목은 #1E293B', async ({ page, sites }) => {
  await page.goto(`${await sites(DETAIL_SITE)}projects/sample-policy-rag/`);
  const style = (loc) => loc.evaluate((el) => {
    const s = getComputedStyle(el);
    return { color: s.color, weight: Number(s.fontWeight), underline: s.textDecorationLine, thickness: s.textDecorationThickness };
  });
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  const current = await style(nav.locator('[aria-current="page"]'));
  const normal = await style(nav.getByRole('link', { name: '자기소개서' }));
  expect(current.color).toBe('rgb(23, 70, 187)');
  expect(current.weight).toBeGreaterThanOrEqual(700);
  expect(current.underline).toContain('underline');
  expect(normal.color).toBe('rgb(30, 41, 59)');
  expect(normal.underline).toBe('none');
});
