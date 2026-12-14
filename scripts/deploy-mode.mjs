#!/usr/bin/env node
// 배포 여부 판정(plan.md §5, D-09, T041·T050, BATCH-007 B7-F-001).
//
//   node scripts/deploy-mode.mjs    # 이벤트·ref·공개 선택을 읽어 GITHUB_OUTPUT에 is_deploy 기록
//
// GitHub Actions 식의 `==`는 문자열 대소문자를 무시하므로(refs/heads/Main == refs/heads/main) 배포 판정을 식에 두지 않는다.
// 정확히 main을 대상으로 공개를 선택한 수동 실행만 Pages를 게시한다.
// https://docs.github.com/en/actions/reference/workflows-and-actions/expressions
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEPLOY_REF = 'refs/heads/main';

/** 정확(대소문자 구별) 비교. 문자열이 아니면 false. */
export function isDeploy(eventName, ref, publish) {
  return eventName === 'workflow_dispatch' && ref === DEPLOY_REF && publish === 'true';
}

function main() {
  const { GITHUB_EVENT_NAME: eventName, GITHUB_REF: ref, GITHUB_OUTPUT: output, PUBLISH_PAGES: publish } = process.env;
  if (!eventName || !ref || !output) {
    console.error('deploy-mode: GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_OUTPUT 환경 변수가 필요합니다.');
    process.exit(2);
  }
  const value = isDeploy(eventName, ref, publish);
  appendFileSync(output, `is_deploy=${value}\n`);
  console.log(`is_deploy=${value} (${eventName} ${ref})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
