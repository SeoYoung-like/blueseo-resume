# Tasks: GitHub Pages 이력서·포트폴리오 첫 버전 (r1)

**Input**: [spec.md](spec.md), [plan.md](plan.md), [data-model.md](data-model.md), [design-brief.md](design-brief.md), [quickstart.md](quickstart.md)
**Checkbox semantics**: `execution_step` — 체크는 그 단계의 실제 실행 증거가 있을 때만 한다. 기획 중 모두 비운다.
**Tests**: 필수(사용자 SDD/TDD 요구, FR-063). 행동 변경은 Red → Green → 회귀 순서의 별도 T다.
**증거 위치**: `docs/001-github-pages-resume/evidence/<T-ID>.md`(명령, 종료 코드, 출력 요약, 캡처 경로). 아직 미생성.
**표기**: `[P]` 병렬 가능, `[USn]` 사용자 스토리, `[pending_design]` 디자인 원본 수신 전 시각 값 확정 금지(구조·행동 테스트는 진행 가능).

공통 명령(근거: plan.md, 미실행 — `unverified`):

- 단위: `npm test` (= `node --test tests/unit`)
- 빌드: `bundle exec jekyll build --source docs --destination _site --baseurl /blueseo-resume` (로컬 수단은 T006에서 확정)
- 서빙: `node scripts/serve-site.mjs --root _site --prefix /blueseo-resume/ --port 4173`
- E2E: `npx playwright test tests/e2e/<file>`

---

## Phase 0: 준비·조사 (행동 변경 없음)

- [ ] T001 저장소 루트에 `Gemfile`(jekyll ~> 4.3, webrick), `package.json`(type: module, scripts: test/e2e/build-pdf/check), `playwright.config.mjs`, `.gitignore` 보강(`/captures/`, `/test-results/`, `/playwright-report/`)을 만든다.
  - FR-020·051·063 / TDD 비해당(설정) / 검증: `npm ci` 성공, `npm test`가 "테스트 0개"로 종료 0 / 선행 없음 / 증거: evidence/T001.md
- [ ] T002 `docs/_config.yml`에 `title`, `url: https://seoyoung-like.github.io`, `baseurl: /blueseo-resume`, `lang: ko`, `exclude`(기획 폴더 `001-github-pages-resume/`, `.planning-number-lock`), `defaults`(projects 경로 → `layout: project`)를 둔다.
  - FR-003·056 / TDD 비해당(설정, 누출은 T024 검사가 Red→Green으로 보증) / 선행 T001
- [ ] T003 원고 이관: `content-drafts/resume.yml` → `docs/_data/resume.yml`, `content-drafts/projects/*.md` → `docs/projects/*.md`(본문 첫 H1 제거, `layout: project` 추가), `content-drafts/about.md` → `docs/about.md`(front matter `title`, `permalink: /about/` 추가, 본문 H1 처리). `content-drafts/README.md`에 이관 완료·정본 위치 안내 한 줄 추가. 사용자 원문 문장·`(더미)`는 바꾸지 않는다.
  - FR-004·006·007·011 / TDD 비해당(콘텐츠 이동) / 검증: 원본과 이관본의 문장 diff가 H1·front matter 외 0줄 / 선행 T002
- [ ] T004 조사: Jekyll 4.3에서 일반 페이지 front matter `id`가 사용자 값 그대로 `page.id`로 읽히는지 최소 빌드로 확인한다. 불가하면 `project_id`로 개명을 결정하고 data-model.md §2·README 원고 안내·T020 검사 규칙을 갱신한다.
  - FR-006·053 / 조사 / 선행 T006 / 결과가 T011·T020을 막음
- [ ] T005 글꼴: Pretendard 공식 저장소에서 `PretendardVariable.woff2`와 라이선스(OFL)를 받아 `docs/assets/fonts/`에 둔다. 디자인 단계의 무료 자산 확인 결과(design-brief §자산)를 따른다.
  - FR-062 / 비해당(자산) / 선행: 디자인 자산 확인 / 검증: 파일 SHA·출처 URL·라이선스 파일을 evidence에 기록
- [ ] T006 조사: 로컬 Jekyll 빌드 수단 결정(O-03: Ruby 설치 vs Docker `jekyll` 이미지 vs CI 전용). 전역 설치가 필요하면 사용자 확인 후 진행한다. 결정과 확인 명령을 quickstart.md §1에 기록한다.
  - 비해당(환경) / 차단: 로컬 E2E(T012 이후)의 로컬 실행. CI 경로는 차단되지 않음

## Phase 1: 기반 — 테스트 하네스

- [ ] T007 [P] Red: `tests/unit/serve-site.test.mjs` — 접두사 요청 `/blueseo-resume/projects/`가 `_site/projects/index.html`을, 접두사 없는 `/assets/x`가 404를 반환하는지 검사. 기대 실패: 모듈 없음 → 함수 미구현 assert 실패.
  - FR-001·003 / 선행 T001
- [ ] T008 Green: `scripts/serve-site.mjs` 최소 구현(정적 파일, 디렉터리 → index.html, MIME: html/css/js/woff2/pdf/png/svg). 통과 조건: T007 통과. / 선행 T007
- [ ] T009 회귀: `npm test` 전체 통과, 경로 이탈(`..`) 요청 차단 테스트 추가 후 통과. / 선행 T008

## Phase 2: US1 이력서 홈 (P1)

- [ ] T010 [US1] Red: `tests/e2e/home.spec.mjs` — (a) 읽는 순서: nav → `h1` 이름 → 연락처 → 두 PDF 버튼 → 소개 → 경력 → 대표 프로젝트 → 기술/활동/학력/자격, (b) `(더미)` 연락처 4개가 `a` 요소가 아님, (c) 실제 값 fixture(`tests/fixtures/resume-real.yml`)에서 `mailto:`·https 링크, (d) `activities` 제거 fixture에서 섹션 없음, (e) `sample` 프로젝트 제목이 `(더미) `로 1회 시작, (f) `main#resume` 존재와 블록 ID 목록(data-model §3) 일치, (g) 메뉴 순서·`aria-current` 홈. 기대 실패: 페이지 미구현으로 요소 없음.
  - FR-002·004·005·010·011·012·031, US1 AS1·3·4, US2 AS2 / 선행 T003·T004·T008
- [ ] T011 [US1] Green: `_layouts/default.html`, `_includes/nav.html`·`dummy-text.html`·`contact-link.html`·`project-title.html`, `docs/index.html`(블록 ID·`.print-lead` 포함)을 구현해 T010 통과. 시각 스타일 없이 구조만. / 선행 T010
- [ ] T012 [US1] [pending_design] Red: `tests/e2e/responsive.spec.mjs` — 360·768·1280px에서 `document.documentElement.scrollWidth <= clientWidth`, 경력 날짜가 640px 이하에서 제목 위(박스 y 비교)·초과에서 왼쪽 열(x 비교), 메뉴 세 항목이 2줄 이내, 포커스 링 가시(`:focus-visible` outline 폭 > 0). 기대 실패: CSS 없음 → 날짜 열 배치 assert 실패.
  - FR-060·061, US1 AS2 / 선행 T011, 디자인 원본
- [ ] T013 [US1] [pending_design] Green: `docs/assets/site.css`(`:root` 토큰, @font-face `./fonts/PretendardVariable.woff2`, 메뉴·프로필·경력 그리드·반응형)를 디자인 원본 값으로 구현해 T012 통과. / 선행 T012·T005
- [ ] T014 [US1] 회귀: `npm test` + `home`·`responsive` E2E 전체 통과, 360/768/1280 캡처를 evidence에 저장해 디자인 원본과 대조. / 선행 T013

## Phase 3: US2 프로젝트·US3 자기소개서

- [ ] T015 [P] [US2] Red: `tests/e2e/projects.spec.mjs` — 목록 카드 수·순서=`featured_project_ids`, 카드에 제목·요약·상세 링크, 상세 직접 진입 시 프로젝트 메뉴 `aria-current`, 상세 제목 1회(H1 중복 없음)·`(더미) ` 1회, 360px 가로 넘침 없음, 빈 `featured_project_ids` fixture에서 빈 상태 문구. 기대 실패: 목록·상세 레이아웃 없음.
  - FR-001·002·005·006·010·060, US2 AS1~4 / 선행 T011
- [ ] T016 [US2] Green: `docs/projects/index.html`, `_layouts/project.html`(제목→요약→본문, 메타 stack·llm_topics, 선택 필드 조건부)을 구현하고 site.css에 카드·상세 스타일([pending_design] 값). / 선행 T015
- [ ] T017 [P] [US3] Red: `tests/e2e/about.spec.mjs` — `/blueseo-resume/about/` 직접 진입, 메뉴 활성, `h2` 네 개 순서, 예시 문단 텍스트 `(더미)` 시작, 본문 최대폭 40rem 이하. 기대 실패: about 페이지 없음.
  - FR-001·002·007·011, US3 AS1·2 / 선행 T011
- [ ] T018 [US3] Green: `docs/about.md` 레이아웃 연결과 본문 폭 스타일. / 선행 T017
- [ ] T019 [US2][US3] 회귀: 단위·E2E 전체 통과, 캡처 evidence. / 선행 T016·T018

## Phase 4: US7-a 원고 검사 (PR 실패 조건)

- [ ] T020 [P] [US7] Red: `tests/unit/check-content.test.mjs` + fixtures(`missing-id/`, `duplicate-id/`, `ok/`) — 없는 대표 ID·중복 ID·중복 프로젝트 `id`에서 실패 결과와 해당 ID, 정상에서 통과, `(더미)` 목록이 파일·위치·문구를 포함(YAML은 경로 `profile.contact.email` 형식, Markdown은 줄 번호). 기대 실패: 모듈 없음 후 판정 함수 assert 실패.
  - FR-053·054, US7 AS4·5, SC-006 / 선행 T004
- [ ] T021 [US7] Green: `scripts/check-content.mjs`(yaml 파서, front matter 파싱, 종료 코드, `$GITHUB_STEP_SUMMARY` 표). / 선행 T020
- [ ] T022 [P] [US7] Red: `tests/unit/check-links.test.mjs` + fixture `_site`(`broken-link/`, `unprefixed-asset/`, `planning-leak/`, `ok/`) — 없는 대상, 접두사 없는 루트 경로, 기획 폴더 파일 존재에서 실패·원본 페이지·대상·이유 보고, 정상 통과, 외부 링크 무시. 기대 실패: 모듈 없음 후 assert 실패.
  - FR-003·052·056, US7 AS3, SC-001·006 / 선행 T001
- [ ] T023 [US7] Green: `scripts/check-links.mjs`(`node-html-parser`, `href`/`src`/`srcset` 수집, 디렉터리 해석, 퍼센트 인코딩 해제, `#fragment` 제거). / 선행 T022
- [ ] T024 [US7] 회귀: 실제 `_site`에서 두 검사 통과(기획 폴더 exclude 확인 포함), fixture 실패 재확인. / 선행 T021·T023·T019

## Phase 5: US4 기본 PDF (P1)

- [ ] T025 [US4] Red: `tests/e2e/print-default.spec.mjs` — `page.emulateMedia({ media: 'print' })`에서 nav·버튼·편집기 `display:none`, `@page` A4 14mm(계산 스타일·PDF 크기로 확인), `.print-lead` `break-inside: avoid`, 긴 제목 fixture(`tests/fixtures/resume-long.yml`)에서 제목과 첫 불릿이 같은 페이지(PDF 텍스트 페이지별 추출로 확인). 기대 실패: print.css 없음.
  - FR-030, US4 AS1, Edge Case 1 / 선행 T019
- [ ] T026 [US4] Green: `docs/assets/print.css`(`@media print`, `@page`, 숨김, `.print-lead`, 흰 배경·진한 글자, 날짜 정렬) [pending_design 세부 값]. / 선행 T025
- [ ] T027 [P] [US4] Red: `tests/unit/pdf-links.test.mjs` — 로컬 origin `http://127.0.0.1:4173/blueseo-resume/x/`를 공개 `https://seoyoung-like.github.io/blueseo-resume/x/`로, 외부 링크·`mailto:`는 그대로 바꾸는 함수. 그리고 `tests/unit/verify-pdf.test.mjs` — fixture PDF(정상, 한글 누락, localhost 링크, Letter 크기)에서 FR-022 a~d 판정. 기대 실패: 함수 없음.
  - FR-021·022 / 선행 T001
- [ ] T028 [US4] Green: `scripts/build-pdf.mjs`(새 컨텍스트, `document.fonts.ready`, 링크 재작성, `page.pdf` A4·preferCSSPageSize·printBackground), `scripts/verify-pdf.mjs`(pdfjs-dist 텍스트·크기·링크 주석, 홈 `main#resume` 문자열 비교). 홈의 **기본 PDF 다운로드** 링크 `{{ '/resume.pdf' | relative_url }}`. / 선행 T026·T027
- [ ] T029 [US4] 회귀: 빌드 → 서빙 → PDF → 검증 → 링크 검사(`resume.pdf` 포함) 전체 통과. 원고 한 문장 추가 후 재실행해 웹·PDF 모두 새 문장 포함 확인(US4 AS2, SC-003). 저장본을 주입한 컨텍스트와 무관하게 PDF 동일(AS5). / 선행 T028·T024

## Phase 6: US5·US6 인쇄 편집 (P1/P2)

- [ ] T030 [P] [US5][US6] Red: `tests/unit/print-layout.test.mjs` — `step(0,+1)=2`, `step(24,+1)=24`, `step(0,-1)=0`, 13회 증가 24에서 정지, `storageKey('/blueseo-resume')='resume-print-layout:v1:/blueseo-resume/'`, `storageKey('')='resume-print-layout:v1:/'`, `parseStored` 손상 4종(비JSON·비객체·version 2·blocks 배열) → 기본, 블록 단위 오류 4종(25·홀수·문자열·startNewPage 'yes') → 해당 블록 기본, 없는 ID 무시, `serialize` 형식, 첫 블록 나눔 무시 규칙. 기대 실패: 모듈 없음 후 assert.
  - FR-031·034·040·041, US5 AS2·3·6, US6 AS2·3 / 선행 T001
- [ ] T031 [US5][US6] Green: `docs/assets/print-layout.js` 순수 함수 구현. / 선행 T030
- [ ] T032 [US5] Red: `tests/e2e/print-editor.spec.mjs` — 열기(복사본 표시, 복사본 내 `id` 중복 0, 포커스 이동), 블록 선택 목록 이름·값, +/− 화면 반영(`margin-top` 계산값), 새 페이지 토글 표시, 첫 블록 나눔 안내, 임시저장 → 새로고침 → 복원·"저장됨" 상태, 저장 후 변경 → "저장되지 않은 변경", 닫기→재열기 탭 값 유지, 닫기/Esc 포커스 복귀, 초기화 후 재열기 기본, 순서 바꾼 원고 fixture 복원, 키보드만으로 전 조작(Tab/Enter/Space). 인쇄: `window.print`를 스텁해 호출 시점 `body.print-editing`과 적용값 확인, 반환(취소 모사) 후 편집 상태 유지. 기대 실패: 편집기 없음.
  - FR-032~036·040~042·061, US5 AS1~9 / 선행 T031·T026, 편집기 디자인 원본
- [ ] T033 [US5] Green: `_includes/print-editor.html`(편집 영역 마크업, `aria-live` 상태), `docs/assets/print-editor.js`(DOM 연결, 저장 어댑터 try/catch), site.css·print.css의 편집 화면·`body.print-editing` 규칙 [pending_design 시각 값]. / 선행 T032
- [ ] T034 [US6] Red: `tests/e2e/print-editor-resilience.spec.mjs` — `addInitScript`로 `localStorage` getter/setItem 예외 주입 시 기본 배치·실패 상태·조절·인쇄 계속, 손상 저장값 주입 시 기본 배치·콘솔 오류 없음, 블록 단위 오류 부분 복원, 초기화 시 removeItem 예외에도 기본 배치, JS 비활성 컨텍스트에서 세 페이지 본문·메뉴 표시·**PDF로 저장** 미표시·**기본 PDF 다운로드** 표시. 기대 실패: 예외 처리 없으면 오류·버튼 노출.
  - FR-041~044, US6 AS1~4 / 선행 T033
- [ ] T035 [US6] Green: T034 실패 지점 최소 수정. / 선행 T034
- [ ] T036 [US5][US6] 회귀: 단위·E2E 전체, 기본 PDF(T029) 재실행해 편집기 추가 후에도 기본 PDF 무변화(편집 UI 미포함, 개인 배치 미적용). / 선행 T035

## Phase 7: US7-b 원고 편집 경로·PR 검사·배포

- [ ] T037 [P] [US7] Red: `tests/e2e/mobile-capture.spec.mjs` 또는 `tests/unit/capture-list.test.mjs` — 캡처 대상 목록(홈·목록·상세 1편·자기소개서)과 파일명 규칙, 360px 뷰포트. 기대 실패: 스크립트 없음.
  - FR-051, US7 AS2 / 선행 T019
- [ ] T038 [US7] Green: `scripts/capture-mobile.mjs`(출력 `captures/360-*.png`). / 선행 T037
- [ ] T039 [US7] README 갱신: **이력서 수정 / 자기소개서 수정 / 프로젝트 추가** 경로 표(정본 `docs/` 경로), 편집 브랜치 → PR → Actions 산출물(웹·PDF·캡처)·요약 확인 → `main` 반영 흐름, `github.dev`(`.` 키), `sample: true`·`(더미)`·대표 ID 교체 방법, 검사 실패 사유별 수정 방법. 기존 README의 사용자 문장은 보존·필요 부분만 갱신.
  - FR-050, US7 AS1 / TDD 비해당(문서) / 검증: README의 모든 상대 링크가 존재(check-links를 README에 적용하거나 수동 확인) / 선행 T024·T028
- [ ] T040 [US7] 조사: `actions/configure-pages`가 `pull_request` 이벤트에서 `base_path`를 반환하는지, Pages가 아직 비활성인 저장소에서 PR 실행이 실패하지 않는지 공식 문서로 확인하고 plan.md §5에 결과 반영. / 선행 없음 / 차단 T041
- [ ] T041 [US7] `.github/workflows/site.yml` 작성(plan.md §5). 행동 검증(T042)을 위해 PR 실행 단계 순서: 단위 → 빌드 → PDF → 검증 → 링크·콘텐츠 검사 → E2E → 캡처 → 산출물. deploy job 조건·권한·concurrency 포함.
  - FR-051·055 / TDD 대상은 워크플로 실행(T042) / 선행 T036·T038·T040
- [ ] T042 [US7] Red/Green(워크플로 실행 증거): 사용자 허락 범위에서 원격에 브랜치를 올릴 수 있을 때 PR 세 개(또는 한 PR의 커밋 세 개)로 (a) 정상 원고 한 줄 변경 → 성공·산출물 3종·`(더미)` 요약, (b) 깨진 내부 링크 → 실패, (c) 없는 대표 ID → 실패, (d) `verify-pdf`가 실패하도록 주입 → build 실패·deploy 미실행(PR에서는 deploy 조건 자체를 로그로 확인, main 주입은 하지 않음)을 기록. push·PR 생성은 사용자 확인 필요.
  - FR-051~055, US7 AS2~6, SC-006·007 / 선행 T041, 사용자 허락
- [ ] T043 [US7] 회귀: 로컬 전체(`npm test`, 빌드, PDF, 검사, E2E) 통과 + 정상 PR 재실행 통과. / 선행 T042

## Phase 8: 수동 검수·배포 관문 (개발QA·배포QA 인계)

- [ ] T044 Windows Chrome·Edge 수동 PDF 점검(quickstart.md §3 체크리스트 전 항목): 편집 PDF(8mm 여백 + 다른 블록 새 페이지) 저장 전후 비교, 한글 복사, 링크, 제목+첫 본문, 빈 장, 인쇄 취소 후 상태, 두 PDF의 `(더미)` 접두사, 기본 PDF와 웹 원고 일치. 브라우저 버전·OS 빌드를 기록.
  - FR-030~036, SC-004·005 / 비해당(수동) / 선행 T043
- [ ] T045 Safari·Firefox(가능 시)·iOS Safari·Android Chrome 열람 점검(quickstart §4). 미보유 기기는 미확인으로 기록. / 선행 T043
- [ ] T046 배포 관문(사용자 확인 필요): Pages Source를 **GitHub Actions**로 설정, `main` 반영, 첫 배포 실행. 공개 원고에 남은 `(더미)` 항목 목록을 사용자에게 제시하고 공개 여부 확인. / 선행 T044, 사용자 승인
- [ ] T047 배포 후 확인: 실제 주소에서 세 페이지·상세 직접 진입, CSS·글꼴·이미지, 메뉴, **기본 PDF 다운로드**, 인쇄 편집 열기·저장 복원(quickstart §5). / 선행 T046

---

## 요구 → 작업 연결

| 요구 | 작업 |
|---|---|
| FR-001~003 | T002, T007~T009, T010~T011, T015~T018, T022~T024, T047 |
| FR-004~007 | T003, T010~T011, T015~T018 |
| FR-010~012 | T010~T011, T015~T016, T017, T044 |
| FR-020~023 | T025~T029, T036 |
| FR-030~036 | T025~T026, T030~T036, T044 |
| FR-040~044 | T030~T036 |
| FR-050~056 | T020~T024, T037~T043 |
| FR-060~063 | T012~T014, T032, 전 Red/Green 작업 |
| SC-001~007 | T024, T014, T029, T044, T036/T044, T042, T042 |

## 의존 순서

Phase 0 → 1 → 2(US1) → 3(US2·US3) → 4(검사) → 5(US4 기본 PDF) → 6(US5·US6 인쇄 편집) → 7(PR·배포 워크플로) → 8(수동·배포 관문). AGENTS.md의 "원고와 페이지 → 기본 PDF → 인쇄 편집 → 배포" 순서와 같다. `[pending_design]` 작업은 디자인 원본(design-brief §수신 조건) 수신 전 시각 값을 확정하지 않는다.
