// T039 검증: README의 모든 저장소 상대 링크 대상이 존재한다(FR-050). 외부 URL·조각 링크는 대상이 아니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const README = readFileSync(path.join(REPO, 'README.md'), 'utf8');

test('README 저장소 상대 링크: 대상 파일·폴더가 모두 존재', () => {
  const targets = [...README.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((m) => m[1])
    .filter((t) => !/^[a-z][a-z0-9+.-]*:/i.test(t) && !t.startsWith('#'));
  assert.ok(targets.length >= 8, `링크 ${targets.length}개`);
  const missing = targets.filter((t) => !existsSync(path.join(REPO, decodeURIComponent(t.split('#')[0]))));
  assert.deepEqual(missing, []);
});

test('README 원고 편집 안내: 세 경로·github.dev·확인할 결과·공개 켜고 끄기', () => {
  for (const s of ['docs/_data/resume.yml', 'docs/about.md', 'docs/projects/', 'github.dev', '`.` 키', 'sample: true', 'featured_project_ids', '`npm run site`', '_site/resume.pdf', '360-project-detail.png', '`npm run site:publish`', 'Unpublish site']) {
    assert.ok(README.includes(s), s);
  }
});
