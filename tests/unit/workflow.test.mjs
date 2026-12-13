// T050: PR 검사·배포 워크플로(.github/workflows/site.yml)를 yaml로 읽어 plan.md §5 이벤트 표를 단언한다(FR-051·055, US7 AS2·6, SC-007).
// 조건 식은 tests/unit/support/gh-expr.mjs로 이벤트별 문맥에서 실제로 평가한다. 실제 Actions 실행은 T042(원격, 사용자 확인 O-06 후).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { evalField } from './support/gh-expr.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const FILE = path.join(REPO, '.github', 'workflows', 'site.yml');
const wf = () => YAML.parse(readFileSync(FILE, 'utf8'));

// 이벤트별 github 문맥(plan §5 표의 네 행 + PR의 merge ref).
const EVENTS = {
  pr: { event_name: 'pull_request', ref: 'refs/pull/7/merge' },
  push_main: { event_name: 'push', ref: 'refs/heads/main' },
  dispatch_main: { event_name: 'workflow_dispatch', ref: 'refs/heads/main' },
  dispatch_branch: { event_name: 'workflow_dispatch', ref: 'refs/heads/edit-resume' },
};
const DEPLOY = { pr: false, push_main: true, dispatch_main: true, dispatch_branch: false };

const steps = (w) => w.jobs.build.steps;
const byUse = (w, prefix) => steps(w).filter((s) => String(s.uses ?? '').startsWith(prefix));
const byRun = (w, re) => steps(w).filter((s) => re.test(String(s.run ?? '')));
const one = (list, what) => {
  assert.equal(list.length, 1, `${what} 단계 정확히 1개`);
  return list[0];
};
/** build job의 mode 단계가 이벤트 문맥에서 GITHUB_OUTPUT에 쓰는 is_deploy 값. */
function isDeployFor(w, github) {
  const mode = steps(w).find((s) => s.id === 'mode');
  assert.ok(mode, 'id: mode 단계(is_deploy 계산)');
  const line = evalField(mode.run, { github });
  const m = /is_deploy=(true|false)/.exec(line);
  assert.ok(m, `is_deploy 출력: ${line}`);
  return m[1];
}
const stepCtx = (isDeploy) => ({ steps: { mode: { outputs: { is_deploy: isDeploy } } } });
const needsCtx = (isDeploy) => ({ needs: { build: { outputs: { is_deploy: isDeploy }, result: 'success' } } });
const conditionText = (s) => String(s.if ?? '');

test('트리거 3종: main 대상 PR, main push, 수동 실행', () => {
  const w = wf();
  assert.deepEqual(Object.keys(w.on).sort(), ['pull_request', 'push', 'workflow_dispatch']);
  assert.deepEqual(w.on.pull_request.branches, ['main']);
  assert.deepEqual(w.on.push.branches, ['main']);
});

test('build 출력 is_deploy는 mode 단계 하나에서 계산: push·수동 main만 true, PR·main 외 수동은 false', () => {
  const w = wf();
  assert.equal(String(w.jobs.build.outputs.is_deploy).replace(/\s/g, ''), '${{steps.mode.outputs.is_deploy}}');
  for (const [name, github] of Object.entries(EVENTS)) assert.equal(isDeployFor(w, github), String(DEPLOY[name]), name);
  assert.equal(steps(w)[0].id, 'mode', '판정이 첫 단계(이후 모든 조건의 근거)');
});

test('Pages 업로드는 is_deploy == true일 때만, 같은 build의 _site(PDF 포함)를 올린다', () => {
  const w = wf();
  const pages = one(byUse(w, 'actions/upload-pages-artifact@'), 'Pages 업로드');
  assert.equal(pages.with.path, '_site');
  assert.equal(evalField(pages.if, stepCtx('true')), true);
  assert.equal(evalField(pages.if, stepCtx('false')), false);
  const order = steps(w);
  const verify = order.findIndex((s) => /verify-pdf\.mjs/.test(s.run ?? ''));
  const bundle = order.findIndex((s) => /test -s _site\/resume\.pdf/.test(s.run ?? ''));
  assert.ok(verify >= 0 && bundle > verify && order.indexOf(pages) > bundle, 'PDF 생성·검증 → 묶음 확인 → Pages 업로드');
  assert.equal(evalField(order[bundle].if, stepCtx('true')), true);
});

test('PR 산출물 3종·캡처는 is_deploy != true일 때만(이벤트 이름 조건 없음), 누락이면 실패', () => {
  const w = wf();
  const uploads = byUse(w, 'actions/upload-artifact@');
  assert.deepEqual(
    uploads.map((s) => [s.with.name, s.with.path, s.with['if-no-files-found']]),
    [
      ['site', '_site', 'error'],
      ['resume-pdf', '_site/resume.pdf', 'error'],
      ['mobile-captures', 'captures/', 'error'],
    ],
  );
  const capture = one(byRun(w, /capture-mobile\.mjs/), '캡처');
  assert.match(capture.run, /node scripts\/capture-mobile\.mjs --site _site --out captures/);
  for (const s of [...uploads, capture]) {
    assert.doesNotMatch(conditionText(s), /event_name/, `${s.name}: 이벤트 이름 조건 없음`);
    assert.equal(evalField(s.if, stepCtx('false')), true, s.name);
    assert.equal(evalField(s.if, stepCtx('true')), false, s.name);
  }
  assert.ok(steps(w).indexOf(capture) < steps(w).indexOf(uploads[0]), '캡처 후 업로드');
});

test('deploy·deploy-dry-run 모두 needs: build, 성공 기본 조건(상태 함수 없음), is_deploy 하나로 갈림', () => {
  const w = wf();
  const { deploy, 'deploy-dry-run': dry } = w.jobs;
  for (const [name, job] of [['deploy', deploy], ['deploy-dry-run', dry]]) {
    assert.deepEqual([job.needs].flat(), ['build'], name);
    assert.doesNotMatch(conditionText(job), /always\(\)|failure\(\)|cancelled\(\)|success\(\)|event_name/, `${name}: build 실패 시 건너뜀(기본 success())`);
  }
  for (const [name, github] of Object.entries(EVENTS)) {
    const value = isDeployFor(w, github);
    assert.equal(evalField(deploy.if, needsCtx(value)), DEPLOY[name], `deploy ${name}`);
    assert.equal(evalField(dry.if, needsCtx(value)), !DEPLOY[name], `deploy-dry-run ${name}`);
  }
  assert.ok(dry.steps.some((s) => /would deploy/.test(s.run ?? '')), 'dry-run은 배포 대신 기록');
  assert.ok(!JSON.stringify(dry).includes('deploy-pages'), 'dry-run은 배포 액션 없음');
});

test('deploy job 권한·환경: pages write·id-token write만, environment github-pages, deploy-pages 사용', () => {
  const w = wf();
  const { deploy } = w.jobs;
  assert.deepEqual(deploy.permissions, { pages: 'write', 'id-token': 'write' });
  assert.equal(deploy.environment.name, 'github-pages');
  const step = one(deploy.steps.filter((s) => String(s.uses ?? '').startsWith('actions/deploy-pages@')), 'deploy-pages');
  assert.match(String(deploy.environment.url), new RegExp(`steps\\.${step.id}\\.outputs\\.page_url`));
  assert.deepEqual(w.permissions, { contents: 'read' }, '최상위는 읽기만');
  for (const name of ['build', 'deploy-dry-run']) assert.equal(w.jobs[name].permissions, undefined, `${name}: 추가 권한 없음`);
});

test('동시성: main ref는 pages 그룹·진행 중 취소 안 함, 그 밖(PR·다른 브랜치 수동)은 ref별 check 그룹·취소', () => {
  const w = wf();
  const expect = {
    pr: ['check-refs/pull/7/merge', true],
    push_main: ['pages', false],
    dispatch_main: ['pages', false],
    dispatch_branch: ['check-refs/heads/edit-resume', true],
  };
  for (const [name, github] of Object.entries(EVENTS)) {
    assert.deepEqual([evalField(w.concurrency.group, { github }), evalField(w.concurrency['cancel-in-progress'], { github })], expect[name], name);
  }
});

test('build 단계 순서: checkout → Ruby → Node → npm ci → Chromium → 단위 → Jekyll+fixture → PDF 생성·검증 → 링크·원고 → E2E → 캡처 → 업로드', () => {
  const w = wf();
  const s = steps(w);
  const at = (pred, what) => {
    const i = s.findIndex(pred);
    assert.ok(i >= 0, `${what} 단계 없음`);
    return i;
  };
  const uses = (p) => (x) => String(x.uses ?? '').startsWith(p);
  const run = (re) => (x) => re.test(String(x.run ?? ''));
  const seq = [
    at(uses('actions/checkout@'), 'checkout'),
    at(uses('ruby/setup-ruby@'), 'setup-ruby'),
    at(uses('actions/setup-node@'), 'setup-node'),
    at(run(/^npm ci --no-audit --no-fund$/m), 'npm ci'),
    at(run(/npx playwright install --with-deps chromium/), 'Playwright Chromium'),
    at(run(/^npm test$/m), '단위 테스트'),
    at(run(/bash scripts\/build-sites\.sh/), 'Jekyll+fixture'),
    at(run(/build-pdf\.mjs --site _site/), 'PDF 생성'),
    at(run(/verify-pdf\.mjs --pdf _site\/resume\.pdf --html _site\/index\.html/), 'PDF 검증'),
    at(run(/check-links\.mjs --site _site/), '링크 검사'),
    at(run(/check-content\.mjs --docs docs/), '원고 검사'),
    at(run(/npx playwright test/), 'E2E'),
    at(run(/capture-mobile\.mjs/), '캡처'),
    at(uses('actions/upload-artifact@'), '업로드'),
  ];
  assert.deepEqual(seq, [...seq].sort((a, b) => a - b), `순서 ${seq}`);
  const ruby = s.find(uses('ruby/setup-ruby@'));
  assert.equal(ruby.with['bundler-cache'], true);
  assert.equal(String(ruby.with['ruby-version']), '3.3');
  const node = s.find(uses('actions/setup-node@'));
  assert.equal(String(node.with['node-version']), '24');
  assert.equal(node.with.cache, 'npm');
  // 검사·생성 단계는 조건 없이 항상 실행(실패하면 job 실패 → 후속 job 건너뜀).
  for (const i of seq.slice(3, 12)) assert.equal(s[i].if, undefined, `${s[i].name}: 조건 없음`);
});

test('T040: 모든 빌드는 /blueseo-resume 고정, Pages 메타데이터 조회(configure-pages) 없음, 공개 URL 고정', () => {
  const w = wf();
  const text = readFileSync(FILE, 'utf8');
  assert.equal(w.jobs.build.env.BASEURL, '/blueseo-resume');
  assert.equal(w.jobs.build.env.PUBLIC_URL, 'https://seoyoung-like.github.io/blueseo-resume/');
  assert.doesNotMatch(text, /configure-pages/);
  assert.match(one(byRun(w, /build-pdf\.mjs/), 'PDF').run, /--public "\$PUBLIC_URL"/);
  assert.match(one(byRun(w, /verify-pdf\.mjs/), 'PDF 검증').run, /--public "\$PUBLIC_URL"/);
});

test('액션은 GitHub 공식(actions/*)과 ruby/setup-ruby만, 버전 태그 고정(브랜치 참조 없음)', () => {
  const w = wf();
  const all = Object.values(w.jobs).flatMap((j) => j.steps.map((s) => s.uses).filter(Boolean));
  assert.ok(all.length >= 7);
  for (const u of all) {
    assert.match(u, /^(actions\/[a-z-]+|ruby\/setup-ruby)@v\d+(\.\d+){0,2}$/, u);
  }
});
