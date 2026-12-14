// T050: PR 검사·배포 워크플로(.github/workflows/site.yml)를 yaml로 읽어 plan.md §5 이벤트 표를 단언한다(FR-051·055, US7 AS2·6, SC-007).
// 조건 식은 tests/unit/support/gh-expr.mjs로 이벤트별 문맥에서 실제로 평가한다. 실제 Actions 실행은 T042(원격, 사용자 확인 O-06 후).
// 배포 판정(is_deploy)은 식이 아니라 mode job이 실행하는 scripts/deploy-mode.mjs이므로, 시험도 그 스크립트를 런너와 같은
// 환경 변수로 실제 실행해 값을 얻는다(B7-F-001: Actions 식 ==는 대소문자를 무시한다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { evalField } from './support/gh-expr.mjs';
import { isDeploy } from '../../scripts/deploy-mode.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const FILE = path.join(REPO, '.github', 'workflows', 'site.yml');
const wf = () => YAML.parse(readFileSync(FILE, 'utf8'));

// 이벤트별 github 문맥(plan §5 표의 네 행 + PR의 merge ref) + 정확 비교 경계(대소문자·유사 문자·태그·PR).
const EVENTS = {
  pr: { event_name: 'pull_request', ref: 'refs/pull/7/merge' },
  push_main: { event_name: 'push', ref: 'refs/heads/main', publish: 'true' },
  dispatch_main: { event_name: 'workflow_dispatch', ref: 'refs/heads/main' },
  dispatch_main_off: { event_name: 'workflow_dispatch', ref: 'refs/heads/main', publish: 'false' },
  dispatch_main_publish: { event_name: 'workflow_dispatch', ref: 'refs/heads/main', publish: 'true' },
  dispatch_branch: { event_name: 'workflow_dispatch', ref: 'refs/heads/edit-resume', publish: 'true' },
  dispatch_Main: { event_name: 'workflow_dispatch', ref: 'refs/heads/Main', publish: 'true' },
  dispatch_MAIN: { event_name: 'workflow_dispatch', ref: 'refs/heads/MAIN', publish: 'true' },
  dispatch_lookalike: { event_name: 'workflow_dispatch', ref: 'refs/heads/Mᴀin', publish: 'true' },
  dispatch_tag_main: { event_name: 'workflow_dispatch', ref: 'refs/tags/main', publish: 'true' },
  pr_head_main: { event_name: 'pull_request', ref: 'refs/heads/main' },
};
const DEPLOY = { pr: false, push_main: false, dispatch_main: false, dispatch_main_off: false, dispatch_main_publish: true, dispatch_branch: false, dispatch_Main: false, dispatch_MAIN: false, dispatch_lookalike: false, dispatch_tag_main: false, pr_head_main: false };

const steps = (w) => w.jobs.build.steps;
const byUse = (w, prefix) => steps(w).filter((s) => String(s.uses ?? '').startsWith(prefix));
const byRun = (w, re) => steps(w).filter((s) => re.test(String(s.run ?? '')));
const one = (list, what) => {
  assert.equal(list.length, 1, `${what} 단계 정확히 1개`);
  return list[0];
};
const modeStep = (w) => {
  const step = w.jobs.mode?.steps?.find((s) => s.id === 'mode');
  assert.ok(step, 'mode job의 id: mode 단계(is_deploy 계산)');
  return step;
};
/**
 * mode job의 판정 단계를 런너와 같은 입력(기본 환경 변수 GITHUB_EVENT_NAME·GITHUB_REF, GITHUB_OUTPUT 파일)으로 실제 실행해
 * GITHUB_OUTPUT에 쓴 is_deploy 값을 돌려준다. run 명령은 `node <스크립트>` 한 줄이어야 하고 식 치환이 없어야 한다.
 */
function isDeployFor(w, github) {
  const step = modeStep(w);
  const m = /^node (scripts\/[\w-]+\.mjs)$/.exec(String(step.run).trim());
  assert.ok(m, `mode 단계 run은 node 스크립트 한 줄: ${step.run}`);
  const dir = mkdtempSync(path.join(tmpdir(), 'deploy-mode-'));
  try {
    const output = path.join(dir, 'output');
    const r = spawnSync(process.execPath, [m[1]], {
      cwd: REPO,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_EVENT_NAME: github.event_name, GITHUB_REF: github.ref, GITHUB_OUTPUT: output, PUBLISH_PAGES: github.publish },
    });
    assert.equal(r.status, 0, r.stderr);
    const lines = readFileSync(output, 'utf8').trim().split('\n');
    assert.equal(lines.length, 1, `GITHUB_OUTPUT 한 줄: ${lines}`);
    const out = /^is_deploy=(true|false)$/.exec(lines[0]);
    assert.ok(out, `is_deploy 출력: ${lines[0]}`);
    return out[1];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const stepCtx = (isDeploy) => ({ needs: { mode: { outputs: { is_deploy: isDeploy }, result: 'success' } } });
const needsCtx = (isDeploy) => ({ needs: { build: { outputs: { is_deploy: isDeploy }, result: 'success' } } });
const conditionText = (s) => String(s.if ?? '');

test('트리거 3종: main 대상 PR, main push, 수동 실행', () => {
  const w = wf();
  assert.deepEqual(Object.keys(w.on).sort(), ['pull_request', 'push', 'workflow_dispatch']);
  assert.deepEqual(w.on.pull_request.branches, ['main']);
  assert.deepEqual(w.on.push.branches, ['main']);
  assert.equal(w.on.workflow_dispatch.inputs.publish.type, 'boolean');
  assert.equal(w.on.workflow_dispatch.inputs.publish.default, false);
});

test('공개를 선택한 main 수동 실행만 is_deploy를 켠다', () => {
  const w = wf();
  for (const [name, github] of Object.entries(EVENTS)) assert.equal(isDeployFor(w, github), String(DEPLOY[name]), name);
  const step = modeStep(w);
  assert.deepEqual(step.env, { PUBLISH_PAGES: '${{ inputs.publish == true }}' }, '공개 선택은 단계 환경 변수로 전달');
  assert.equal(w.jobs.mode.env, undefined);
  assert.equal(w.jobs.mode.if, undefined, 'mode job은 항상 실행');
  assert.equal(String(w.jobs.mode.outputs.is_deploy).replace(/\s/g, ''), '${{steps.mode.outputs.is_deploy}}');
  assert.deepEqual([w.jobs.build.needs].flat(), ['mode'], 'build는 판정 뒤 실행');
  assert.equal(String(w.jobs.build.outputs.is_deploy).replace(/\s/g, ''), '${{needs.mode.outputs.is_deploy}}', 'build 출력은 판정을 그대로 전달');
  const [checkout, node] = w.jobs.mode.steps;
  assert.match(String(checkout.uses), /^actions\/checkout@/);
  assert.equal(checkout.with['sparse-checkout'], 'scripts/deploy-mode.mjs');
  assert.match(String(node.uses), /^actions\/setup-node@/);
  assert.equal(w.jobs.mode.steps.indexOf(step), 2, 'checkout → setup-node → 판정');
  // 이전 식(대소문자 무시)이 같은 사례를 배포로 판정했음을 시험 평가기로 기록한다(회귀 기준).
  const legacy = "${{ (github.event_name == 'push' || github.event_name == 'workflow_dispatch') && github.ref == 'refs/heads/main' }}";
  assert.equal(evalField(legacy, { github: EVENTS.dispatch_Main }), true, '식 비교는 Main을 main과 같다고 본다');
});

test('deploy-mode isDeploy: 바이트 정확 비교(대소문자·유사 문자·공백·접두 차이와 비문자열은 false)', () => {
  assert.equal(isDeploy('push', 'refs/heads/main', 'true'), false);
  assert.equal(isDeploy('workflow_dispatch', 'refs/heads/main', 'true'), true);
  for (const publish of [undefined, 'false', '', 'TRUE', true]) {
    assert.equal(isDeploy('workflow_dispatch', 'refs/heads/main', publish), false);
  }
  for (const [e, r] of [
    ['push', 'refs/heads/Main'],
    ['workflow_dispatch', 'refs/heads/MAIN'],
    ['workflow_dispatch', 'refs/heads/Mᴀin'],
    ['workflow_dispatch', 'refs/heads/main '],
    ['workflow_dispatch', 'refs/heads/main/x'],
    ['workflow_dispatch', 'refs/tags/main'],
    ['workflow_dispatch', 'refs/heads/edit-resume'],
    ['pull_request', 'refs/heads/main'],
    ['pull_request', 'refs/pull/7/merge'],
    ['Push', 'refs/heads/main'],
    ['schedule', 'refs/heads/main'],
    [undefined, 'refs/heads/main'],
    ['push', undefined],
  ]) assert.equal(isDeploy(e, r, 'true'), false, `${e} ${r}`);
});

test('deploy-mode CLI: 입력 환경 변수가 없으면 종료 2, 출력 파일을 쓰지 않음', () => {
  const env = { ...process.env };
  delete env.GITHUB_EVENT_NAME;
  delete env.GITHUB_REF;
  delete env.GITHUB_OUTPUT;
  const r = spawnSync(process.execPath, ['scripts/deploy-mode.mjs'], { cwd: REPO, encoding: 'utf8', env });
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /GITHUB_EVENT_NAME/);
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
  for (const name of ['mode', 'build', 'deploy-dry-run']) assert.equal(w.jobs[name].permissions, undefined, `${name}: 추가 권한 없음`);
});

test('동시성: 판정 뒤 job 수준. 실제 배포만 build pages-build·deploy pages(취소 안 함), 비배포는 ref별 check 그룹·취소, 그룹 이름 겹침 없음', () => {
  const w = wf();
  assert.equal(w.concurrency, undefined, '워크플로 수준 동시성 없음(식과 그룹 이름은 대소문자 무시)');
  assert.equal(w.jobs.mode.concurrency, undefined);
  assert.equal(w.jobs['deploy-dry-run'].concurrency, undefined);
  for (const [name, github] of Object.entries(EVENTS)) {
    const value = isDeployFor(w, github);
    const build = w.jobs.build.concurrency;
    const deploy = w.jobs.deploy.concurrency;
    const buildCtx = { github, ...stepCtx(value) };
    const deployCtx = { github: { ...github, run_id: '4242' }, ...needsCtx(value) };
    const got = {
      build: [evalField(build.group, buildCtx), evalField(build['cancel-in-progress'], buildCtx)],
      deploy: [evalField(deploy.group, deployCtx), evalField(deploy['cancel-in-progress'], deployCtx)],
    };
    if (DEPLOY[name]) {
      assert.deepEqual(got, { build: ['pages-build', false], deploy: ['pages', false] }, name);
    } else {
      assert.deepEqual(got.build, [`check-${github.ref}`, true], name);
      // 그룹 이름은 대소문자를 구별하지 않으므로 소문자로 비교해도 배포 그룹과 달라야 한다.
      for (const g of [got.build[0], got.deploy[0]]) assert.ok(!['pages', 'pages-build'].includes(String(g).toLowerCase()), `${name}: ${g}`);
      assert.equal(got.deploy[0], 'no-deploy-4242', name);
    }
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
