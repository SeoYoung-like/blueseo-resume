// 링크를 보냈을 때 보이는 제목·설명·그림과 브라우저 탭 제목(_includes/share-meta.html).
import { test, expect, readResume, readProjects, expectedTitle, PUBLIC_BASE } from './support/site.mjs';

const meta = (page, name) => page.locator(`head meta[property="og:${name}"]`);

/** 탭 제목 = 공유 제목 = "<페이지> · <이름>", 설명, 공개 주소. */
async function expectShare(page, { title, summary, path }) {
  await expect(page).toHaveTitle(title);
  await expect(meta(page, 'title')).toHaveAttribute('content', title);
  await expect(meta(page, 'url')).toHaveAttribute('content', `${PUBLIC_BASE}${path}`);
  await expect(meta(page, 'description')).toHaveAttribute('content', summary);
  await expect(page.locator('head meta[name="description"]')).toHaveAttribute('content', summary);
}

test('이력서·목록·자기소개서·학습기록: 제목에 이름이 있고 설명은 이력서 소개다', async ({ page, sites }) => {
  const { profile } = readResume();
  for (const [title, path] of [['이력서', ''], ['프로젝트', 'projects/'], ['자기소개서', 'about/'], ['학습기록', 'study/']]) {
    await page.goto((await sites()) + path);
    await expectShare(page, { title: `${title} · ${profile.name}`, summary: profile.summary, path });
  }
});

test('프로젝트 상세: 제목과 설명은 그 프로젝트의 것이고, 그림은 썸네일의 공개 주소다', async ({ page, sites }) => {
  const project = readProjects('project-full').get('fx-full-project');
  const { profile } = readResume('project-full');
  await page.goto(`${await sites('project-full')}projects/fx-full-project/`);
  await expectShare(page, { title: `${expectedTitle(project)} · ${profile.name}`, summary: project.summary, path: 'projects/fx-full-project/' });
  await expect(meta(page, 'image')).toHaveAttribute('content', `${PUBLIC_BASE}assets/fixtures/project-thumbnail.png`);
});

test('이력서 그림은 프로필 사진이고, 사진이 없거나 (더미)·빈 값이면 넣지 않는다', async ({ page, sites }) => {
  await page.goto(await sites('profile-photo'));
  await expect(meta(page, 'image')).toHaveAttribute('content', `${PUBLIC_BASE}assets/fixtures/profile-photo.png`);
  await page.goto(await sites('profile-photo-remote'));
  await expect(meta(page, 'image')).toHaveAttribute('content', 'https://example.invalid/profile.png');
  for (const name of ['editor-layout', 'profile-photo-dummy', 'profile-photo-blank']) {
    await page.goto(await sites(name));
    await expect(meta(page, 'image'), name).toHaveCount(0);
  }
});
