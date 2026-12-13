#!/usr/bin/env node
// 배포 여부 판정(plan.md §5, D-09, T041·T050, BATCH-007 B7-F-001).
//
//   node scripts/deploy-mode.mjs    # GITHUB_EVENT_NAME·GITHUB_REF를 읽어 GITHUB_OUTPUT에 is_deploy=true|false 기록
//
// GitHub Actions 식의 `==`는 문자열 대소문자를 무시하므로(refs/heads/Main == refs/heads/main) 배포 판정을 식에 두지 않는다.
// 이 스크립트는 JavaScript의 `===`로 바이트 단위 정확 비교를 한다: push·workflow_dispatch이면서 ref가 정확히
// refs/heads/main일 때만 true. 대소문자·유사 문자(Mᴀin 등)가 다른 브랜치, 태그, PR(merge ref)은 모두 false.
// https://docs.github.com/en/actions/reference/workflows-and-actions/expressions
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEPLOY_REF = 'refs/heads/main';
export const DEPLOY_EVENTS = Object.freeze(['push', 'workflow_dispatch']);

/** 정확(대소문자 구별) 비교. 문자열이 아니면 false. */
export function isDeploy(eventName, ref) {
  return typeof eventName === 'string' && typeof ref === 'string' && DEPLOY_EVENTS.includes(eventName) && ref === DEPLOY_REF;
}

function main() {
  const { GITHUB_EVENT_NAME: eventName, GITHUB_REF: ref, GITHUB_OUTPUT: output } = process.env;
  if (!eventName || !ref || !output) {
    console.error('deploy-mode: GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_OUTPUT 환경 변수가 필요합니다.');
    process.exit(2);
  }
  const value = isDeploy(eventName, ref);
  appendFileSync(output, `is_deploy=${value}\n`);
  console.log(`is_deploy=${value} (${eventName} ${ref})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
