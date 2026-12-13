<!-- planning-doc-marker: blueseo-resume-planning -->
# 001 GitHub Pages 이력서·포트폴리오 첫 버전 — 기획 인덱스

| 항목 | 값 |
|---|---|
| 기능 ID / 제목 | 001 / GitHub Pages 이력서·포트폴리오 첫 버전 |
| repo root | `D:/github_repo/00_WORK/Commpany_staff/blueseo-resume` |
| canonical feature directory | `docs/001-github-pages-resume/` |
| revision | r4 (r1 독립 리뷰 17건 → r2, r2 수정 영향 리뷰 → r3, r3 확인 리뷰 partially 7건·신규 major 2·minor 2 → r4 자체 반영. 입력 사본 `reviews/r1/`~`reviews/r3/`) |
| 기준 코드 | `main` b958d8f2e2a501421aac71eeb0851008cc208d70 + dirty(사용자 미커밋: README, content-drafts 4개, planning/04~07 수정, AGENTS.md·content-drafts/about.md 신규). 사용자 변경은 수정하지 않음 |
| planning_mode | full (선택 근거: auto — 새 사이트·PDF 파이프라인·브라우저 저장·배포 워크플로가 여러 흐름에 걸침) |
| review_backend | herdr (전체총괄 지시로 전달, controller `w2:p6` 기획-총괄 검증) |
| provider_mode | provider_blocked → 수동 문서 계약 적용(아래) |
| task_checkbox_semantics | execution_step |
| planning_status | ready_for_design (r4. 독립 리뷰 3라운드 회수·지적 전부 반영. 사용자 개별 승인은 없으며 상위 지시의 확정 범위 기준 — 인계 여부는 전체총괄 판단) |
| implementation_gate | pending_design |
| 현재 사용자 승인 | 미확인(r4에 대한 사용자 승인 없음. 상위 지시의 확정 범위만 적용) |
| 실행 | R-20261210-01 / C2674-20261210-01-planning-1 / recommendation_mode auto |

## 원요구·확정·제외 출처

- 사용자 원문: `.chief/spaces/01_이력서_pages/runs/R-20261210-01/intake.md` (SHA256 `cae92e6a…54c7`).
- 구현·검수 기준: `planning/04~07`(작업 트리), 원고 양식 `planning/03`, 배경 `planning/01~02`, 프로젝트 지침 `AGENTS.md`.
- 확정 범위·제외는 spec.md "범위 요약". 상위 지시의 "지켜야 할 것"과 일치.

## 정본

| 역할 | 파일 |
|---|---|
| 요구·수용 기준 | [spec.md](spec.md) |
| 기술 설계·검증 전략 | [plan.md](plan.md) |
| 실행 작업(T001~T051, r2 신규 T048~T050, r4 신규 T051) | [tasks.md](tasks.md) |
| 데이터·저장 형식·상태 | [data-model.md](data-model.md) |
| 실행·수동 검수 | [quickstart.md](quickstart.md) |
| 디자인 인계 | [design-brief.md](design-brief.md) |
| 명세 품질 체크 | [checklists/requirements.md](checklists/requirements.md) |
| 리뷰 기록 | [review-log.md](review-log.md) |

## 부속 문서 판단

| 부속 문서 | 판정 | 이유·원본 | 차단 T·해소 조건 |
|---|---|---|---|
| data-model.md | required | 원고 스키마, 인쇄 블록 ID, `localStorage` 형식·검증, 편집 상태 전이를 새로 정의 | — |
| contracts/ | not_applicable | 외부 API·공개 인터페이스 없음. 저장 형식과 검사 보고 형식은 data-model.md §4·§6이 원본 | — |
| research.md | not_applicable | 기술은 planning/04에서 확정. 남은 작은 불확실성은 조사 작업 T004·T006·T040으로 tasks에 둠 | T006→T048·T004, T004→T010·T020, T040→T050 |
| quickstart.md | required | 로컬 빌드·PDF·검사 명령과 Windows Chrome·Edge 수동 점검이 여러 단계 | — |
| design-brief.md | required | 반응형 세 페이지·편집기 UI·A4 출력 디자인 인계 | `[pending_design]` T012·T013·T051·T036(인쇄 세부 값)·T049(시각 값·형태별 동작만) |
| traceability.md | not_applicable | 요구→작업 표를 tasks.md 하단에 둠. 감사 요구 없음 | — |

## Spec Kit provider 기록

| 항목 | 값 |
|---|---|
| dependency_check_id | dep-R-20261210-01-planning-1 |
| checked_at | 2026-12-10T23:35+09:00 |
| 대상 | specify-cli(Spec Kit 공식 CLI), 프로젝트 `.claude/skills/speckit-*` |
| 조회 | `which specify` 없음, `speckit_runtime.py --integration claude` doctor → `state: cli_missing`, actions [] |
| 판정 | blocked (cli_missing). `--repair`는 uv로 `specify-cli`를 전역 설치하므로 상위 지시의 "전역 설치·업데이트는 needs_user"에 해당해 실행하지 않음 |
| 갱신 전후 버전 | 없음 / 없음 |
| 적용 방식 | native 스킬 미사용. spec/plan/tasks/checklist/analyze는 planning-orchestrator 문서 계약과 Spec Kit 공개 템플릿 구조(User Stories·FR·SC, Technical Context·Constitution Check·Structure, Phase·T-ID)를 수동 적용. `native_skill_invocation`/`native_skill_application`이 아님 |
| constitution | `.specify/memory/constitution.md` 없음 → AGENTS.md를 원칙으로 대응(plan.md Constitution Check) |
| analyze | 수동 정합성 점검(review-log.md "자체 분석"). native analyze 아님 |
| 해소 조건 | 사용자가 Spec Kit 설치를 승인하면 doctor `--repair` 후 r2에서 native 적용 여부 재검토(필수 아님) |

## 단계 기록

| 단계 | 읽은 원문 | 적용·미실행 | 산출물 |
|---|---|---|---|
| constitution | AGENTS.md (SHA `5e4e88c1…ecc62`) | 수동 대응 | plan.md Constitution Check |
| specify | intake.md, planning/04~07, content-drafts | 수동 | spec.md, checklists/requirements.md |
| clarify | 사용자 결정은 문서에 확정. 남은 선택은 아래 결정 표의 제안·미결 | 사용자 질문 없음(제품 범위 미결 없음) | spec.md Assumptions |
| plan | planning/04·05, 로컬 환경 확인 | 수동 | plan.md, data-model.md, quickstart.md, design-brief.md |
| tasks | spec/plan | 수동, TDD Red/Green/회귀 분리 | tasks.md |
| analyze | spec/plan/tasks | 수동 | review-log.md 자체 분석 |

## 결정·미결

| ID | 내용 | 구분 | 근거·담당 | 영향·막는 단계 |
|---|---|---|---|---|
| D-01 | 기획 폴더를 `docs/001-…`에 두되 Jekyll `exclude` + 디렉터리 누출 검사 + 정본 문서에만 넣는 기획 표식 검사(`reviews/**` 고정 증거는 수정 금지) + 임시 소스 permalink 누출 시험 | 제안(적용) | 기획 스킬 폴더 규칙과 `docs/`=사이트 소스 충돌 해소 | FR-056, T002·T022~T024 |
| D-02 | 프로필 사진 제외 | 확인 사실 적용 | intake "논의 중 제안", 최신 04~07에 없음 → 후속 후보 | spec 범위 |
| D-03 | Jekyll 4.3 + Gemfile(github-pages gem 미사용) | 제안 | Actions 빌드라 버전 자유 | T001·T048 |
| D-04 | 검사·PDF·캡처는 Node 스크립트 | 제안 | 로컬 Ruby 없음, Playwright가 Node | T020~T029·T037 |
| D-05 | 인쇄 편집 순수 로직 `print-layout.js` 분리(공개 URL 변환 공용) | 제안 | 단위 TDD | T027·T028·T030·T031 |
| D-06 | 프로젝트 상세는 `docs/projects/*.md` 페이지(컬렉션 아님) | 제안 | README 경로 `docs/projects/` 유지(07 §3) | T004·T016 |
| D-07 | `(더미)` 링크 판정 = 값이 `(더미)`로 시작 | 제안 | 원고 형식 | FR-012 |
| D-08 | 저장본 블록 단위 오류는 해당 블록만 기본값, `savedAt`은 `toISOString()` 형식만 유효·그 외는 블록 복원 + 시각 생략 | 제안(R1-15, R2 재검토) | 06 §2 "손상된 저장 값은 기본 배치"의 세분화 | FR-041, T030·T034 |
| D-09 | PR·main push·수동 실행을 한 워크플로(`site.yml`)로, 이벤트별 생성물 표 고정. main 수동 재배포는 필수 요구가 아닌 운영 선택(FR-055는 main 반영 기준) | 제안(R1-09, R2-09) | 같은 단계 재사용 | T050·T041 |
| D-10 | 외부 링크 깨짐은 첫 버전 실패 대상 아님 | 제안 | 06 §1은 "내부 링크"만 실패 | FR-052 |
| D-11 | `package-lock.json`·`Gemfile.lock` 최초 생성·보관 | 제안(R1-03) | 재현 가능한 CI 설치 | T001·T048 |
| D-12 | 추가 여백은 기본 간격에 더함(`::before` 높이). 측정 기준본은 모든 값 0인 편집 복사본 | 제안(R1-11, R2 재검토) | 기본 간격 보존 | FR-033, T032·T033·T044 |
| D-13 | SC-007은 같은 `needs` 구조의 `deploy-dry-run` 실행/건너뜀으로 증명 | 제안(R1-01) | PR에서 실제 배포 불가 | T050·T042 |
| D-14 | 액션 커밋 SHA 고정 여부 | 제안(미적용, 개발 판단) | 공급망 위험 완화 vs 갱신 비용 | T041 |
| O-01 | Pages Source를 GitHub Actions로 변경 | 미결(설정 변경) | 사용자 / 배포 관문 | T046(3) |
| O-02 | 남은 `(더미)` 항목(이름·연락처·기간 등)을 공개 배포에 포함할지 | 미결(공개) | 사용자 / 배포 관문 | T046(2) |
| O-03 | 로컬 Jekyll 빌드 수단: Docker 공식 ruby 이미지(권장, 전역 설치 없음) 또는 Ruby 설치(전역 설치 → 사용자 확인). CI 전용 개발 경로 없음 | 미결(환경) | 개발(Docker 선택 시) / 사용자(Ruby 설치 시) | T006 → T004 이후 빌드가 필요한 모든 작업, T043 |
| O-04 | Spec Kit CLI 설치 여부 | 미결(전역 설치) | 사용자 / 선택 | 개발 비차단 |
| O-05 | 실명·연락처·기간·성과 실제 값 | 미결(콘텐츠) | 작성자 | 비차단(더미로 첫 버전) |
| O-06 | T042용 원격 브랜치 push·PR 생성 | 미결(외부 전송) | 사용자 / 개발 | T042·T043 |
| O-07 | 디자인 옵션 1~3 | 미결(디자인) | 디자인 | T049 및 `[pending_design]` 시각 값 |

## 승인 근거

r1 초회 독립 리뷰(RV-R-20261210-01-r1-01) 17건 accepted → r2. r2 수정 영향 리뷰(RV-R-20261210-01-r2-01) resolved 9·partially 8·신규 9건 모두 accepted → r3. r3 확인 리뷰(RV-R-20261210-01-r3-01): resolved 10·partially 7, 신규 critical 0·major 2·minor 2, 사용자 결정 필요 없음 → 모두 accepted, r4에 반영하고 자체 확인(full 리뷰 한도: 초회+수정 영향 라운드 사용, 추가 독립 리뷰 없음). 사용자 승인 기록 없음.
