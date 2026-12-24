// T052: 선택 프로필 사진(FR-004, US1 AS6, 002 FR-101·102 중 r5가 바꾸지 않은 부분, r5 design-system "첫 프로필").
// 사진은 인쇄·PDF에도 들어가므로 [data-screen-only]가 아니다(r5 최종 선택이 002 FR-103 "화면 전용"을 대체한다).
// 사진 값은 fixture(합성 무늬 PNG)만 쓴다. 공개 원고(docs/_data/resume.yml)에는 사진이 없다.
import { test, expect, readResume } from './support/site.mjs';

const PHOTO_SRC = '/blueseo-resume/assets/fixtures/profile-photo.png';

const openHome = async (page, sites, name) => page.goto(await sites(name));

/** 이름 묶음(.print-lead)과 사진 틀의 위치. 글꼴 로드 뒤 한 번에 읽는다. */
async function layout(page) {
  return page.evaluate(async () => {
    await document.fonts.load('16px "Pretendard Variable"');
    await document.fonts.ready;
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    const q = (s) => document.querySelector(s);
    return {
      main: rect(q('main#resume')),
      identity: rect(q('main#resume .profile > .print-lead')),
      h1: rect(q('main#resume h1')),
      figure: rect(q('main#resume .profile-photo')),
      img: rect(q('main#resume .profile-photo img')),
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });
}

test.describe('사진 없음(기본 원고)', () => {
  test('사진 요소와 자리가 없다: 프로필 안에는 이름 묶음뿐이고 이름이 본문 왼쪽 끝에서 시작한다', async ({ page, sites }) => {
    expect(readResume().profile.photo ?? '').toBe('');
    await openHome(page, sites);
    await expect(page.locator('.profile-photo, main#resume img')).toHaveCount(0);
    await expect(page.locator('main#resume .profile > *')).toHaveCount(1);
    const l = await layout(page);
    expect(Math.abs(l.h1.x - l.main.x), '이름 왼쪽이 본문 왼쪽과 같다').toBeLessThanOrEqual(1);
    expect(Math.abs(l.identity.width - l.main.width), '이름 묶음이 전체 폭').toBeLessThanOrEqual(1);
  });
});

test.describe('사진 있음(profile-photo)', () => {
  test('이미지는 baseurl 경로로 로드되고 대체 텍스트는 앞뒤 공백을 지운 photo_alt이며 인쇄 대상 본문 안에 있다', async ({ page, sites }) => {
    const resume = readResume('profile-photo');
    await openHome(page, sites, 'profile-photo');
    const img = page.locator('main#resume .profile > figure.profile-photo > img');
    await expect(img).toHaveCount(1);
    await expect(img).toHaveAttribute('src', PHOTO_SRC);
    await expect(img).toHaveAttribute('alt', resume.profile.photo_alt.trim());
    await expect(img).not.toHaveAttribute('loading', 'lazy');
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0), '이미지 로드').toBe(true);
    expect(await img.evaluate((el) => [el.naturalWidth, el.naturalHeight])).toEqual([300, 400]);
    // 사진은 인쇄·PDF에 함께 들어간다: 화면 전용이 아니다.
    await expect(page.locator('.profile-photo[data-screen-only], [data-screen-only] .profile-photo')).toHaveCount(0);
    // 이름이 DOM에서 사진보다 앞이다(화면 배치는 CSS가 바꾼다).
    const order = await page.evaluate(() => {
      const h1 = document.querySelector('main#resume h1');
      const fig = document.querySelector('.profile-photo');
      return Boolean(h1.compareDocumentPosition(fig) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(order).toBe(true);
    // 사진은 인쇄 블록 밖이므로 블록 ID 목록은 그대로다.
    await expect(page.locator('.profile-photo [data-print-block], [data-print-block] .profile-photo')).toHaveCount(0);
  });

  test('프로필 블록 텍스트에 사진 설명이 섞이지 않는다(figcaption 없음)', async ({ page, sites }) => {
    await openHome(page, sites, 'profile-photo');
    await expect(page.locator('main#resume figcaption')).toHaveCount(0);
    await expect(page.locator('main#resume [data-print-block="profile"]')).not.toContainText('가상의 무늬 사진');
  });

  for (const [width, expected] of [[360, 96], [640, 96], [641, 134.4], [768, 134.4], [1280, 134.4]]) {
    test.describe(`${width}px`, () => {
      test.use({ viewport: { width, height: 900 } });

      test(`사진 틀 ${expected}px 정사각형, ${width <= 640 ? '이름 위(왼쪽 정렬)' : '이름 왼쪽(윗선 맞춤)'}, 가로 넘침 없음`, async ({ page, sites }) => {
        await openHome(page, sites, 'profile-photo');
        const l = await layout(page);
        expect(l.figure, '사진 틀(figure.profile-photo)이 있다').not.toBeNull();
        expect(l.figure.width, `사진 폭 ${l.figure.width}`).toBeCloseTo(expected, 1);
        expect(l.figure.height, `사진 높이 ${l.figure.height}`).toBeCloseTo(expected, 1);
        expect(l.img.width, '이미지는 1px 테두리 안쪽').toBeCloseTo(expected - 2, 1);
        expect(l.scrollWidth, `scrollWidth ${l.scrollWidth} > clientWidth ${l.clientWidth}`).toBeLessThanOrEqual(l.clientWidth);
        if (width <= 640) {
          expect(l.figure.bottom, '사진 아래끝 ≤ 이름 묶음 위끝').toBeLessThanOrEqual(l.identity.y + 1);
          expect(Math.abs(l.figure.x - l.identity.x), '사진과 이름 왼쪽 정렬').toBeLessThanOrEqual(1);
        } else {
          expect(l.figure.x, '사진이 본문 왼쪽 끝').toBeCloseTo(l.main.x, 0);
          expect(l.figure.right, '사진 오른쪽끝 ≤ 이름 왼쪽끝').toBeLessThanOrEqual(l.identity.x + 1);
          expect(Math.abs(l.figure.y - l.identity.y), '사진과 이름 묶음 윗선').toBeLessThanOrEqual(1);
          expect(l.identity.x - l.figure.right, '사진과 이름 사이 24px').toBeCloseTo(24, 0);
        }
      });
    });
  }

  test('인쇄 매체: 사진은 134.4px로 이름 왼쪽에 있고 로드돼 있다', async ({ page, sites }) => {
    await openHome(page, sites, 'profile-photo');
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: 688, height: 900 });
    const l = await layout(page);
    expect(l.figure, '사진 틀(figure.profile-photo)이 있다').not.toBeNull();
    expect(l.figure.width).toBeCloseTo(134.4, 1);
    expect(l.figure.right).toBeLessThanOrEqual(l.identity.x + 1);
    expect(await page.locator('main#resume .profile-photo img').evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  });
});

test.describe('사진 값 경계', () => {
  test('https 주소는 바꾸지 않고, 공백뿐인 photo_alt는 alt=""다', async ({ page, sites }) => {
    await openHome(page, sites, 'profile-photo-remote');
    const img = page.locator('main#resume .profile-photo img');
    await expect(img).toHaveCount(1);
    await expect(img).toHaveAttribute('src', readResume('profile-photo-remote').profile.photo);
    await expect(img).toHaveAttribute('alt', '');
  });

  for (const [fixture, why] of [['profile-photo-dummy', '(더미)로 시작'], ['profile-photo-blank', '공백뿐']]) {
    test(`${fixture}: photo가 ${why}이면 사진 요소와 자리가 없다`, async ({ page, sites }) => {
      await openHome(page, sites, fixture);
      await expect(page.locator('.profile-photo, main#resume img')).toHaveCount(0);
      await expect(page.locator('main#resume .profile > *')).toHaveCount(1);
      const l = await layout(page);
      expect(Math.abs(l.h1.x - l.main.x)).toBeLessThanOrEqual(1);
    });
  }
});
