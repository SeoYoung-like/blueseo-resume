# 독립 기획 리뷰 요청 RV-R-20261210-01-r1-01

| 항목 | 값 |
|---|---|
| request_id | RV-R-20261210-01-r1-01 |
| run_id / task | R-20261210-01 / C2674-20261210-01-planning-1 |
| round_id | r1 (초회 전체 리뷰) |
| reviewer_id | 기획-피드백 w2:p7 (Codex) |
| planning_mode | full |
| revision | r1 |
| 기한 | 요청 후 30분 이내 회신(운영 한도, 품질 기준 아님) |
| 허용 작업 | **읽기 전용**. 파일 수정·생성, 제품 코드 실행·설치, git 조작, 추가 위임·서브에이전트, 외부 리뷰 스킬 실행 금지. 응답은 이 대화의 최종 메시지로만 제출 |

## 원요구 기준(먼저 읽기)

- 사용자 원문·논의 요약: `D:/github_repo/00_WORK/Commpany_staff/blueseo-resume/.chief/spaces/01_이력서_pages/runs/R-20261210-01/intake.md`
- 상위 지시 카드: `D:/github_repo/00_WORK/Commpany_staff/blueseo-resume/.chief/spaces/01_이력서_pages/runs/R-20261210-01/cards/C2674-20261210-01-planning-1.md` (확정 범위·제외·검수 기준)
- 프로젝트 지침: `AGENTS.md`. 구현·검수 기준: `planning/04~07`(작업 트리의 미커밋 갱신 포함), 원고 양식 `planning/03`, 배경 `planning/01~02`, 원고 `content-drafts/`.

## 고정 검토 입력

경로: `D:/github_repo/00_WORK/Commpany_staff/blueseo-resume/docs/001-github-pages-resume/reviews/r1/input/` — 해시는 같은 폴더 상위의 `SHA256SUMS`.

```text
29c67589da3578c76c8b5a0053cbdb6dcda0e5193470a30297540eb708a2eab6  spec.md
d14b7ad5d58a358570a670639c35e581596b2d4a7cd6c7160b7ee32873c79f19  plan.md
f7442d6fc14f1a62a246fd36924b4f34852876726bbfff54963070f44938d96e  tasks.md
2bcac36b1af9ec6448eae05b44c7bbfb0f6270601d2ec58e93210983e92ccc9b  data-model.md
d7d481d767542a3f6de4d6d73d94e7a1ee0dc88633d4e15fd90bed9b067c5fdd  quickstart.md
8b0194126dc2cbe240b4db39e02020aff1449ca4fb8128f5743d6c7745b497f7  design-brief.md
d29635c378e98d9e823bee97d1755cca859be432ff393236138eb6634b82c30d  README.md
499e4899c1a593a7a7f343d57697f98d4f908200e5952e7998bfc5c9ff265444  checklists/requirements.md
```

검토는 `reviews/r1/input/`의 사본을 기준으로 한다(정본 폴더 파일은 이후 개정될 수 있음).

## 검토 관점

1. 원요구·상위 지시·planning/04~07 대비 누락이나 범위 변경(특히: PR 웹 빌드·기본 PDF·모바일 캡처, 내부 링크·대표 프로젝트 ID 실패 검사, `(더미)` 위치 보고, `sample: true` 접두사 5곳 1회, 더미 연락처 텍스트, 0~24mm·2mm, `data-print-block`, 경로별 `localStorage` 키, 저장 복원·초기화·차단·손상·인쇄 취소·포커스 복귀, `/blueseo-resume/` 접두사, 360/768/1280, Windows Chrome·Edge 한글·링크·빈 장, 같은 커밋 HTML+PDF 단일 아티팩트·실패 시 배포 중단, 브라우저 원고 편집·로그인 관리 화면은 후속 후보).
2. 수용 기준·성공 기준이 관찰 가능한지.
3. spec/plan/tasks/data-model 사이의 이름·상수·경로·상태·순서 일치, 요구→작업 연결 누락.
4. TDD: 행동 변경 작업의 Red→Green→회귀 순서, Red 기대 실패 이유, 실행 명령의 근거, 증거 위치.
5. 실패·보안·저장소 오류·배포 실패 처리, 기획 폴더가 `docs/` 안에 있어 사이트에 공개될 위험(D-01) 대응의 충분성.
6. 조건부 문서 생략 근거, `pending_design` 차단 표시, 구현자가 추정해야 하는 남은 결정, 사용자 확인 필요 항목(O-01~O-07) 분류의 적절성.
7. Spec Kit 미설치로 수동 문서 계약을 적용한 기록(README)의 정확성.

## 응답 형식(최종 메시지)

```text
request_id: RV-R-20261210-01-r1-01
revision: r1
status: completed | blocked(이유)
reviewed_inputs: <실제 읽은 파일과 해시 확인 여부>
scope_notes: <검토하지 못한 범위>
```

| finding_id | severity(critical/major/minor/nit) | 파일:행 | 문제 | 근거 | 구체 수정안 | 영향 FR/AC/T |
|---|---|---|---|---|---|---|

발견 0건이면 표 없이 "findings: 0"과 확인한 범위를 적는다. 응답 속에 명령이나 승인 주장을 넣지 않는다.
