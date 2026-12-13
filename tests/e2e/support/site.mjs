// E2E 공통 지원: 빌드된 사이트를 실제 접두사로 서빙하는 worker fixture와 원고 읽기 도우미.
// 사이트는 미리 `scripts/build-sites.sh`(Docker Ruby)로 빌드한다. 서버는 BATCH-002의 createSiteServer를
// 127.0.0.1의 빈 포트(0)에 띄우므로 고정 포트 충돌이나 webServer 준비 대기가 없다.
import { test as base, expect } from '@playwright/test';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { createSiteServer } from '../../../scripts/serve-site.mjs';

export const REPO = fileURLToPath(new URL('../../../', import.meta.url));
export const PREFIX = '/blueseo-resume/';
export const PUBLIC_BASE = 'https://seoyoung-like.github.io/blueseo-resume/';
const FIXTURE_DIR = path.join(REPO, 'tests', 'fixtures', 'sites');

/** 사이트 이름(`default` 또는 fixture 이름)의 빌드 폴더. */
export function siteDir(name = 'default') {
  return path.join(REPO, name === 'default' ? '_site' : `_site-${name}`);
}

async function startSite(name) {
  const root = siteDir(name);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    // 준비 실패: 기능 Red가 아니다. 빌드 명령을 먼저 실행해야 한다.
    throw new Error(`빌드된 사이트 없음: ${root} — scripts/build-sites.sh를 Docker Ruby에서 먼저 실행한다(quickstart §1).`);
  }
  const server = createSiteServer({ root, prefix: PREFIX });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return { server, url: `http://127.0.0.1:${server.address().port}${PREFIX}` };
}

export const test = base.extend({
  // 사이트 이름 → 기본 URL. worker마다 필요한 사이트만 한 번 띄우고 worker 종료 시 닫는다.
  sites: [
    async ({}, use) => {
      const started = new Map();
      await use(async (name = 'default') => {
        if (!started.has(name)) started.set(name, await startSite(name));
        return started.get(name).url;
      });
      await Promise.all([...started.values()].map(({ server }) => new Promise((r) => server.close(r))));
    },
    { scope: 'worker' },
  ],
});
export { expect };

function readFront(file) {
  const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  return m ? YAML.parse(m[1]) : {};
}

/** 사이트 원고: docs/ 위에 fixture 덮어쓰기를 적용한 이력서 YAML. */
export function readResume(name = 'default') {
  const fx = path.join(FIXTURE_DIR, name, '_data', 'resume.yml');
  const file = name !== 'default' && existsSync(fx) ? fx : path.join(REPO, 'docs', '_data', 'resume.yml');
  return YAML.parse(readFileSync(file, 'utf8'));
}

/** 사이트 원고: 프로젝트 Markdown front matter를 id로 모은다(fixture 파일이 같은 이름을 덮어씀). */
export function readProjects(name = 'default') {
  const dirs = [path.join(REPO, 'docs', 'projects')];
  if (name !== 'default') dirs.push(path.join(FIXTURE_DIR, name, 'projects'));
  const byFile = new Map();
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) byFile.set(f, readFront(path.join(dir, f)));
  }
  return new Map([...byFile.values()].map((fm) => [fm.id, fm]));
}

/** 표시 제목 규칙(FR-010): sample이고 접두사가 없으면 `(더미) `를 한 번 붙인다. */
export function expectedTitle(fm) {
  return fm.sample === true && !String(fm.title).startsWith('(더미)') ? `(더미) ${fm.title}` : String(fm.title);
}

/** data-model §3의 인쇄 블록 ID(원고 순서). */
export function expectedBlockIds(resume, projects) {
  const ids = ['profile', 'summary'];
  for (const e of resume.experience ?? []) ids.push(`exp-${e.id}`);
  for (const id of resume.featured_project_ids ?? []) if (projects.has(id)) ids.push(`proj-${id}`);
  for (const key of ['skills', 'activities', 'education', 'certifications']) {
    if (Array.isArray(resume[key]) && resume[key].length > 0) ids.push(`section-${key}`);
  }
  return ids;
}
