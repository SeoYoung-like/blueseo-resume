// T027: 기본 PDF·인쇄 복사본 공용 링크 재작성(FR-021). docs/assets/print-layout.js#toPublicUrl은 Node·브라우저 공용 ES module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPublicUrl } from '../../docs/assets/print-layout.js';

const PUBLIC = 'https://seoyoung-like.github.io/blueseo-resume/';
const LOCAL_PAGE = 'http://127.0.0.1:4173/blueseo-resume/';

test('로컬 origin의 절대 URL은 공개 origin으로 바꾸고 경로·조각·쿼리를 유지', () => {
  assert.equal(toPublicUrl('http://127.0.0.1:4173/blueseo-resume/x/', LOCAL_PAGE, PUBLIC), 'https://seoyoung-like.github.io/blueseo-resume/x/');
  assert.equal(toPublicUrl('http://127.0.0.1:4173/blueseo-resume/x/?a=1#b', LOCAL_PAGE, PUBLIC), 'https://seoyoung-like.github.io/blueseo-resume/x/?a=1#b');
});

test('상대·루트 상대·조각 경로는 페이지 URL 기준으로 해석한 뒤 공개 URL로', () => {
  assert.equal(toPublicUrl('projects/alpha/', LOCAL_PAGE, PUBLIC), 'https://seoyoung-like.github.io/blueseo-resume/projects/alpha/');
  assert.equal(toPublicUrl('/blueseo-resume/projects/alpha/', LOCAL_PAGE, PUBLIC), 'https://seoyoung-like.github.io/blueseo-resume/projects/alpha/');
  assert.equal(toPublicUrl('../about/', `${LOCAL_PAGE}projects/alpha/`, PUBLIC), 'https://seoyoung-like.github.io/blueseo-resume/projects/about/');
  assert.equal(toPublicUrl('#featured', LOCAL_PAGE, PUBLIC), 'https://seoyoung-like.github.io/blueseo-resume/#featured');
});

test('외부 링크·mailto·tel은 그대로', () => {
  for (const href of ['https://github.com/example-fixture', 'http://example.com/a', 'mailto:fixture@example.com', 'tel:+82-10-0000-0000']) {
    assert.equal(toPublicUrl(href, LOCAL_PAGE, PUBLIC), href);
  }
});

test('이미 공개 사이트에서 연 페이지(인쇄 복사본)는 같은 공개 URL을 돌려준다', () => {
  assert.equal(toPublicUrl('projects/alpha/', PUBLIC, PUBLIC), 'https://seoyoung-like.github.io/blueseo-resume/projects/alpha/');
  assert.equal(toPublicUrl('https://seoyoung-like.github.io/blueseo-resume/about/', PUBLIC, PUBLIC), 'https://seoyoung-like.github.io/blueseo-resume/about/');
});

test('해석할 수 없는 href는 바꾸지 않는다', () => {
  assert.equal(toPublicUrl('http://[', LOCAL_PAGE, PUBLIC), 'http://[');
});
