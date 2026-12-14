<!-- planning-doc-marker: blueseo-resume-planning -->
# Review Log: 001 GitHub Pages 이력서 (full · herdr)

- 원요구 기준: intake.md(SHA256 cae92e6aa7d4…), 상위 카드 C2674-20261210-01-planning-1, AGENTS.md, planning/04~07.
- 리뷰 입력: `reviews/r1/input/` + `reviews/r1/SHA256SUMS` (revision r1).
- 요청 원문: `reviews/r1/request.md`. 원 응답 보관: `reviews/r1/response.md`(수신 후).
- 조회 방법: `herdr agent get w2:p7`, `herdr agent read w2:p7 --source recent-unwrapped` (HERDR_SOCKET_PATH=00_company 세션 소켓, 자식 프로세스 한정).

## 대상 검증

| 항목 | 값 |
|---|---|
| controller | w2:p6 label `기획-총괄`, terminal term_6623a8e814eb67, workspace w2, tab w2:t3, session 00_company, server fingerprint 3dc17214…e710, find --search all match 1 (2026-12-10T14:34Z) |
| reviewer | w2:p7 label `기획-피드백`, 같은 workspace w2·tab w2:t3, agent codex, terminal term_6623a8e8966a98, status done, interactive_ready true, completion_seq 37, state_change_seq 37 |
| 후보 수 | 1 (label 접두사 `기획-피드백`) |

## 요청 기록

| request/run/round/reviewer | mode/backend·scope | 전송 전 intent·조회키 | receipt/핸들·submitted/unknown | 응답·실제 범위 |
|---|---|---|---|---|
| RV-R-20261210-01-r1-01 / R-20261210-01 / r1 / w2:p7 | full / herdr · 전체 초회 | intent 기록 2026-12-10 23:4x KST. 대화 선택: fresh(기존 화면이 Codex 시작 로고·빈 입력칸·"Context 100% left", 세션 표시 01a2605f-4158-7060-8974-aa405bd72d61 → 방금 기동한 빈 대화로 판단, `/clear` 생략). 조회키: request_id | submitted 2026-12-10T23:42:29+09:00. 전송 직전 verify `verified`(target w2:p7, tab w2:t3), agent get 동일 terminal·completion_seq 37. receipt `cli:agent:prompt` agent_prompted, exit 0. 5초 후 status working, state_change_seq 40 | 회수 2026-12-10T23:47:45+09:00, status done·state_change_seq 42·같은 terminal. 응답 request_id·revision r1 일치, status completed, 입력 8개 해시 일치 확인 보고. 실측(빌드·브라우저·Actions) 범위 밖. 발견 17건(major 11, minor 6). 원문 `reviews/r1/response.md` (SHA256 43239134…b807) |
| RV-R-20261210-01-r2-01 / R-20261210-01 / r2 / w2:p7 | full / herdr · r1 지적 반영 한정 재검토(입력 `reviews/r2/`) | intent 2026-12-10T23:52 KST. 대화 선택: keep — 같은 리뷰어·terminal term_6623a8e8966a98·session 01a2605f-4158-7060-8974-aa405bd72d61, 직전 회수 후 state_change_seq 42 그대로(사이 다른 작업 없음), 같은 발견 R1-01~17의 수정 확인. 조회키: request_id | submitted 2026-12-10T23:52:37+09:00. 직전 verify `verified`(target w2:p7), 같은 session·seq 42. receipt agent_prompted exit 0, 5초 후 working·seq 44 | 회수 2026-12-10T23:57:05+09:00, done·seq 46, 같은 session. request_id·revision r2 일치, completed, r1·r2 입력 해시 일치 보고. R1: resolved 9(01·02·04·05·06·07·08·10·17), partially 8(03·09·11·12·13·14·15·16). 신규 R2-01~09(major 4, minor 5). 원문 `reviews/r2/response.md` (SHA256 f6e03f93…8b53) |
| RV-R-20261210-01-r3-01 / R-20261210-01 / r3 / w2:p7 | full / herdr · r2 지적 반영 한정 확인(입력 `reviews/r3/`) | intent 2026-12-11T00:00 KST. 대화 선택: keep — 같은 리뷰어·terminal·session 01a2605f, 직전 회수 seq 46 이후 다른 작업 없음 확인 후 전송, 같은 발견의 수정 확인. 조회키: request_id | submitted 2026-12-11T00:00:10+09:00. 직전 verify `verified`(target w2:p7), seq 46. receipt agent_prompted exit 0, 5초 후 working·seq 48 | 회수 2026-12-11T00:03:38+09:00, done·seq 50, 같은 session. request_id·revision r3 일치, completed, r2·r3 입력 해시 일치 보고. resolved 10, partially 7(R1-11·14·15·16, R2-02·03·07), 신규 critical 0·major 2(R3-01·02)·minor 2, 사용자 결정 필요 없음. 원문 `reviews/r3/response.md` (SHA256 bfdd936d…d26a) |

## 자체 분석(analyze 대용, 독립 리뷰 아님)

수동 점검 범위: spec FR-001~063 ↔ tasks 요구→작업 표, plan 구조 ↔ tasks 파일 경로, data-model 상수 ↔ spec FR-040, 순서 ↔ AGENTS.md.

| ID | 발견 | 조치 |
|---|---|---|
| A-01 | 원고 fixture 빌드 방식(data_dir 교체)이 plan에 없었음 | plan.md 테스트 전략에 추가(입력 고정 전 반영) |
| A-02 | SC-007(배포 미실행)은 PR에서 deploy 조건상 항상 건너뛰므로 주입 실패만으로 완전 검증 불가 | T042에 한계 명시. 리뷰 의견 대기 |
| A-03 | T004(id 조사)가 빌드 수단 T006에 의존 → 로컬 수단 미결이면 CI 또는 Docker로 수행 가능 | 유지, README O-03 |

## 지적 판정

| 지적 ID·원 응답 | 근거·심각도 | 판정·이유 | 반영 위치·새 개정 | 재검토·남은 조치 |
|---|---|---|---|---|
| R1-01 (response.md) | major | accepted — FR-055·SC-007 증명 불가 타당 | spec SC-007, plan §5 `deploy-dry-run`·`is_deploy`, tasks T050·T042(a)(d), README D-13 / r2 | r2 수정 영향 리뷰 대상 |
| R1-02 (response.md) | major | accepted — 기록만으로 통과 가능 | spec SC-005, quickstart §3 통과 기준, tasks T044 각 브라우저 필수 통과, T046 순서 (1)~(4) / r2 | r2 수정 영향 리뷰 대상 |
| R1-03 (response.md) | major | accepted — 잠금 파일 생성 누락 | plan 의존성 고정, tasks T001(package-lock), T048(Gemfile.lock), README D-11 / r2 | r2 수정 영향 리뷰 대상 |
| R1-04 (response.md) | major | accepted — CI 전용 경로로 T004 수행 불가 | tasks T006(CI 전용 배제)·T048·T004 선행, plan Technical Context, README O-03, quickstart §1 / r2 | r2 수정 영향 리뷰 대상 |
| R1-05 (response.md) | major | accepted — T024와 PDF 순서 충돌 | tasks T024(fixture+기획 제외만), T029(전체 사이트 링크 검사), plan §4-5 / r2 | r2 수정 영향 리뷰 대상 |
| R1-06 (response.md) | major | accepted — 부분 문자열 비교로 누락 통과 | spec FR-022(c)(d), SC-003, plan §4-4, tasks T027 fixture 8종·T029 연락처 변경 / r2 | r2 수정 영향 리뷰 대상 |
| R1-07 (response.md) | major | accepted — 편집 PDF 링크 공개 주소 경로 누락 | spec FR-032, plan §3 `toPublicUrl`·`data-public-base`, tasks T011·T028·T032, quickstart §3·§5, T044·T047 / r2 | r2 수정 영향 리뷰 대상 |
| R1-08 (response.md) | major | accepted — 조각·공개 절대 URL 누락 | spec FR-052, plan §1, tasks T022 fixture·T023 / r2 | r2 수정 영향 리뷰 대상 |
| R1-09 (response.md) | major | accepted — 이벤트별 생산·소비 불일치 | plan §5 이벤트 표·`is_deploy`, tasks T050·T037·T038(4장 확인) / r2 | r2 수정 영향 리뷰 대상 |
| R1-10 (response.md) | major | accepted — Red 불가 순서 | tasks T017 Red 이유 변경(40rem 규칙), T034를 T033 앞으로, T050(워크플로 Red) 신설 / r2 | r2 수정 영향 리뷰 대상 |
| R1-11 (response.md) | major | accepted — 여백 덮어쓰기 위험 | spec FR-033·US5 AS2, plan §3 `--pe-extra`·`::before`, data-model §3, tasks T032 측정, quickstart §3, README D-12 / r2 | r2 수정 영향 리뷰 대상 |
| R1-12 (response.md) | minor | accepted — 다른 경로 누출·더미 보고 대상 | spec FR-054·056, plan §1 표식, data-model §6, tasks T002·T020 planning-copy·T022 permalink fixture / r2 | r2 수정 영향 리뷰 대상 |
| R1-13 (response.md) | minor | accepted — 폭 검수 홈 편중 | spec FR-060·SC-002(12조합), tasks T015·T017·T019 / r2 | r2 수정 영향 리뷰 대상 |
| R1-14 (response.md) | minor | accepted — 대표 원본·접두사 검증 약함 | spec FR-004·SC-004, data-model §1, tasks T010(e)(f) fixture 3종·T015 / r2 | r2 수정 영향 리뷰 대상 |
| R1-15 (response.md) | minor | accepted — savedAt 손상 미정 | 결정: 유효 블록 복원+시각 생략. spec FR-041, data-model §4, tasks T030·T034, README D-08 / r2 | r2 수정 영향 리뷰 대상 |
| R1-16 (response.md) | minor | accepted — pending_design 범위 불일치 | tasks 표기·T032(디자인 비의존)·T049 신설, design-brief 의존 작업 문단, README 판단표 / r2 | r2 수정 영향 리뷰 대상 |
| R1-17 (response.md) | minor | accepted — 결정 번호 불일치 | plan 참조를 README D-03~D-14로 정렬 / r2 | r2 수정 영향 리뷰 대상 |
| R1-03 (r2/response.md) | partially | accepted — plan 잠금 생성 시점 불일치 | plan 의존성 고정 행: Gemfile.lock은 T048 / r3 | r3 확인 리뷰 대상 |
| R1-09 (r2/response.md) | partially | accepted — dry-run 조건이 이벤트명 기반 | plan §5 표: `is_deploy != 'true'` 단일 조건, main 외 수동 실행 행, tasks T050 / r3 | r3 확인 리뷰 대상 |
| R1-11 (r2/response.md) | partially | accepted — 측정 기준·::before 위치 불일치 | plan §3·data-model §3: 기준본=값 0 편집본, 첫 본문 이동 측정, 나눔 별도 사례 / tasks T032, quickstart §3 / r3 | r3 확인 리뷰 대상 |
| R1-12 (r2/response.md) | partially | accepted — 표식 위치·permalink 시험 | 정본 문서만 표식(front matter 뒤), 임시 소스 permalink 해제/복구 시험 — plan §1, tasks T002·T022·T024 / r3 | r3 확인 리뷰 대상 |
| R1-13 (r2/response.md) | partially | accepted — 자기소개서·SC-002 메뉴 줄 수 | spec SC-002, tasks T017·T019 / r3 | r3 확인 리뷰 대상 |
| R1-14 (r2/response.md) | partially | accepted — PDF 두 종 fixture 횟수 | spec SC-004, tasks T029·T036, quickstart §3 / r3 | r3 확인 리뷰 대상 |
| R1-15 (r2/response.md) | partially | accepted — Date.parse가 ISO보다 넓음 | data-model §4 정규식, plan §6, tasks T030 RFC 사례, README D-08 / r3 | r3 확인 리뷰 대상 |
| R1-16 (r2/response.md) | partially | accepted — T032가 디자인 경로에 묶임 | tasks T024·T025 선행을 T011 구조 기준으로, T026 구조 규칙·세부 값 T036, 의존 순서 문단 / r3 | r3 확인 리뷰 대상 |
| R2-01 (r2/response.md) | major | accepted — 리뷰 증거 수정 위험 | tasks T002·plan §1: `reviews/**` 수정 금지, 정본 문서만 표식, README D-01 / r3 | r3 확인 리뷰 대상 |
| R2-02 (r2/response.md) | major | accepted — 프로젝트 0개 PR 캡처 실패 | plan §5 표, tasks T037·T038: 상세·대표 ID 모두 없으면 3장 허용 / r3 | r3 확인 리뷰 대상 |
| R2-03 (r2/response.md) | major | accepted — 인쇄 대상 범위 불일치·URL 병기 | spec FR-022, plan §4-4, data-model §6, design-brief 옵션 3, tasks T027 / r3 | r3 확인 리뷰 대상 |
| R2-04 (r2/response.md) | major | accepted — 작업 트리 정리 위험 | tasks T001·T048, plan 의존성 고정: 새 클론·격리 사본만 / r3 | r3 확인 리뷰 대상 |
| R2-05 (r2/response.md) | minor | accepted — Phase 0 순서·FR-055 연결 | tasks T002 선행·의존 순서 문단, 요구→작업 표에 T048 / r3 | r3 확인 리뷰 대상 |
| R2-06 (r2/response.md) | minor | accepted — localStorage 속성 접근 예외 누락 | tasks T034 (1) 사례 / r3 | r3 확인 리뷰 대상 |
| R2-07 (r2/response.md) | minor | accepted — 14mm 여백 판정 방법 | tasks T025 텍스트 좌표 판정 / r3 | r3 확인 리뷰 대상 |
| R2-08 (r2/response.md) | minor | accepted — 산출물 이름 불일치 | quickstart §2, plan §5 표, tasks T039 / r3 | r3 확인 리뷰 대상 |
| R2-09 (r2/response.md) | minor | accepted — 수동 재배포 필수화 | spec FR-055 원요구 기준 복원, README D-09, tasks T042 / r3 | r3 확인 리뷰 대상 |
| R1-11 (r3/response.md) | partially | accepted — 기준본·측정 대상 불일치 | spec US5 AS2·plan §3: 기준본=값 0 편집본·첫 본문 좌표 / tasks T044 개별 사례+조합 복원, quickstart §3 조합 복원 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R1-14 (r3/response.md) | partially | accepted — 편집 PDF 출력 대상 미확인 | R3-01과 함께 tasks T036 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R1-15 (r3/response.md) | partially | accepted — 존재하지 않는 날짜 통과 | plan §6·data-model §4 왕복 검사, tasks T030 `2026-02-30` 사례 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R1-16 (r3/response.md) | partially | accepted — T028이 디자인 옵션에 묶임·페이지 선행 | plan §4-4·tasks T027·T028 두 표기 fixture, 실제 적용 T036 / R3-02와 같이 T016 선행 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R2-02 (r3/response.md) | partially | accepted — spec US7 AS2 예외 누락 | spec US7 AS2 캡처 4장/3장/실패 규칙 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R2-03 (r3/response.md) | partially | accepted — PDF 문자열 제거 방식 모호 | plan §4-4 DOM 위치 기반 기대 텍스트, tasks T027 동일 URL 본문 fixture / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R2-07 (r3/response.md) | partially | accepted — 오른쪽·아래 여백 미판정 | tasks T025: CSSPageRule 네 방향 선언값 + `print-margin` fixture 네 가장자리 거리 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R3-01 (r3/response.md) | major | accepted — 편집 PDF가 복사본 출력인지 미확인 | tasks T036: 실제 인쇄 버튼 경로, 복사본 전용 나눔 확인 후 제목 검사 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R3-02 (r3/response.md) | major | accepted — 디자인 비의존 경로에 목록·상세 구조 누락 | tasks T016 정적 구조로 한정, T051(스타일·3폭) 신설, T029·T034 선행 T016, 의존 순서 문단 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R3-m1 (r3/response.md) | minor | accepted — SC-004 연결 누락 | tasks 요구→작업 표 SC-004에 T029·T036 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |
| R3-m2 (r3/response.md) | minor | accepted — 인쇄 세부 디자인 작업 ID 불일치 | README 판단표·design-brief 의존 작업을 T036·T051로 / r4 | 자체 확인 완료(아래). 추가 독립 리뷰 없음 |

## r4 자체 확인(독립 리뷰 아님)

- 점검: R3 응답의 남은 수정안 11건이 위 반영 위치에 들어갔는지, 새 ID T051이 요구→작업 표(FR-060~063·SC-002)·의존 순서·README·design-brief에 일관되게 연결됐는지, 개정 표기(spec/plan/tasks/data-model/quickstart/design-brief/README r4) 일치.
- 결과: 불일치 없음(grep 대조). 한계: 자체 점검이며 r4 전체에 대한 독립 리뷰는 수행하지 않았다(full 한도: 초회 + 수정 영향 2라운드 사용). 다음 단계(디자인·개발)에서 발견 시 기획 개정으로 회신.
