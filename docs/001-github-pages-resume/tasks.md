<!-- planning-doc-marker: blueseo-resume-planning -->
# Tasks: GitHub Pages 이력서·포트폴리오 첫 버전 (r4)

**Input**: [spec.md](spec.md) r4, [plan.md](plan.md) r4, [data-model.md](data-model.md), [design-brief.md](design-brief.md), [quickstart.md](quickstart.md)
**Checkbox semantics**: `execution_step` — 체크는 그 단계의 실제 실행 증거가 있을 때만 한다. 기획 중 모두 비운다.
**Tests**: 필수(사용자 SDD/TDD 요구, FR-063). 행동 변경은 Red → Green → 회귀 순서의 별도 T다. 이미 통과하는 특성화 검사는 Red로 세지 않는다.
**증거 위치**: `docs/001-github-pages-resume/evidence/<T-ID>.md`(명령, 종료 코드, 출력 요약, 캡처 경로). 아직 미생성.
**표기**: `[P]` 병렬 가능, `[USn]` 사용자 스토리, `[pending_design]` 디자인 원본 수신 전에는 **시각 값과 디자인 형태별 동작만** 확정하지 않는다. 구조·행동 테스트와 구현은 진행한다.
**ID**: r1 ID를 보존하고 r2 신규 작업은 T048~T050, r4 신규는 T051이다. 실행 순서는 문서 순서와 각 작업의 "선행"을 따른다.

공통 명령(근거: plan.md, 미실행 — `unverified`). 빌드가 필요한 모든 명령은 T006에서 확정한 로컬 환경에서 실행한다.

- 단위: `npm test` (= `node --test "tests/unit/**/*.test.mjs"`. `node --test tests/unit`은 테스트 0개일 때 종료 1이므로 쓰지 않는다 — evidence/T001.md)
- 빌드: `bundle exec jekyll build --source docs --destination _site --baseurl /blueseo-resume` (Docker 선택 시 T006이 정한 래퍼 명령)
  - T006 확정(2026-12-12, Docker 공식 `ruby:3.3-bookworm`, 저장소 루트 PowerShell): `docker run --rm -v "${PWD}:/srv/site" -w /srv/site -e BUNDLE_PATH=/srv/site/.bundle/vendor -e BUNDLE_FROZEN=true ruby:3.3-bookworm bash -lc "bundle install && bundle exec jekyll build --source docs --destination _site --baseurl /blueseo-resume"`. Git Bash는 `MSYS_NO_PATHCONV=1`과 `-v "$(pwd -W):/srv/site"`를 쓴다. 상세는 quickstart.md §1.
- 서빙: `node scripts/serve-site.mjs --root _site --prefix /blueseo-resume/ --port 4173`
- E2E: `npx playwright test tests/e2e/<file>`

---

## Phase 0: 준비·조사 (행동 변경 없음)

- [ ] T001 저장소 루트에 `package.json`(type: module, scripts: test/e2e/build-pdf/check, devDependencies: playwright, @playwright/test, yaml, node-html-parser, pdfjs-dist)을 만들고 `npm install`로 `package-lock.json`을 최초 생성한다. `Gemfile`(jekyll ~> 4.3, webrick), `playwright.config.mjs`, `.gitignore` 보강(`/captures/`, `/test-results/`, `/playwright-report/`, `/_site-*/`)을 만든다.
  - FR-020·051·063 / TDD 비해당(설정) / 완료 기준: 새 클론 또는 격리된 임시 사본에서 `npm ci` 성공(작업 트리를 `git clean` 등으로 정리하지 않는다 — 미커밋 사용자 자료 보존), `npm test`가 테스트 0개로 종료 0 / 선행 없음 / 증거: evidence/T001.md
- [ ] T006 조사·환경: 로컬 Jekyll 빌드 수단을 정한다(O-03). 권장: Docker 공식 `ruby` 이미지에서 `bundle`·`jekyll` 실행(전역 설치 없음). 대안: Ruby 설치(전역 설치 → 사용자 확인 필요). **CI 전용은 개발 루프 수단으로 쓰지 않는다**(CI는 T041 이후 생김). 확정 명령을 quickstart.md §1과 이 파일 공통 명령에 기록한다.
  - 비해당(환경) / 완료 기준: 임시 최소 소스(`index.md` 한 개)로 `jekyll build`가 `_site`를 생성 / 선행 T001 / 차단: T048 이후 빌드가 필요한 모든 작업
- [ ] T048 T006 환경에서 `bundle lock --add-platform x86_64-linux`로 `Gemfile.lock`을 최초 생성한다.
  - FR-055 / 비해당(설정) / 완료 기준: 새 클론 또는 격리된 임시 사본에서 T006 명령의 `bundle install`(잠금 사용)과 `jekyll build` 성공 / 선행 T006
- [ ] T002 `docs/_config.yml`에 `title`, `url: https://seoyoung-like.github.io`, `baseurl: /blueseo-resume`, `lang: ko`, `exclude`(기획 폴더 `001-github-pages-resume/`, `.planning-number-lock`), `defaults`(`projects` 경로 → `layout: project`)를 둔다. 기획 폴더의 **정본 문서**(README·spec·plan·tasks·data-model·quickstart·design-brief·review-log·checklists/requirements)에만 `<!-- planning-doc-marker: blueseo-resume-planning -->`를 넣는다(front matter가 있으면 그 뒤, 없으면 첫 줄). `reviews/**`의 고정 입력·원 응답·SHA256SUMS는 수정하지 않는다.
  - FR-003·056 / TDD 비해당(설정, 누출 보증은 T022·T024의 Red→Green) / 선행 T001(T006·T048과 병렬 가능)
- [ ] T003 원고 이관: `content-drafts/resume.yml` → `docs/_data/resume.yml`, `content-drafts/projects/*.md` → `docs/projects/*.md`(본문 첫 H1 제거, `layout: project`), `content-drafts/about.md` → `docs/about.md`(front matter `title`, `permalink: /about/`, 본문 H1 처리). `content-drafts/README.md`에 이관 완료·정본 위치 한 줄 추가. 사용자 원문 문장·`(더미)`는 바꾸지 않는다.
  - FR-004·006·007·011 / TDD 비해당(콘텐츠 이동) / 검증: 원본과 이관본 문장 diff가 H1·front matter 외 0줄 / 선행 T002
- [ ] T004 조사: Jekyll 4.3에서 일반 페이지 front matter `id`가 사용자 값 그대로 `page.id`로 읽히는지 T006 환경의 최소 빌드로 확인한다. 불가하면 `project_id`로 개명을 결정하고 data-model.md §2·README 원고 안내·T020 검사 규칙을 갱신한다.
  - FR-006·053 / 조사 / 선행 T048·T003 / 차단 T010·T020
- [ ] T005 글꼴: Pretendard 공식 저장소에서 `PretendardVariable.woff2`와 라이선스(OFL)를 받아 `docs/assets/fonts/`에 둔다. 디자인 단계의 무료 자산 확인 결과(design-brief §자산)를 따른다.
  - FR-062 / 비해당(자산) / 선행: 디자인 자산 확인 / 검증: 파일 SHA·출처 URL·라이선스 파일을 evidence에 기록

## Phase 1: 기반 — 테스트 하네스

- [ ] T007 [P] Red: `tests/unit/serve-site.test.mjs` — 접두사 요청 `/blueseo-resume/projects/`가 `_site/projects/index.html`을, 접두사 없는 `/assets/x`가 404를, `..` 경로 이탈이 403/404를 반환하는지 검사. 기대 실패: 모듈 없음 → 함수 미구현 assert 실패.
  - FR-001·003 / 선행 T001
- [ ] T008 Green: `scripts/serve-site.mjs` 최소 구현(정적 파일, 디렉터리 → index.html, MIME: html/css/js/woff2/pdf/png/svg, 경로 이탈 차단). 통과 조건: T007 통과. / 선행 T007
- [ ] T009 회귀: `npm test` 전체 통과, 리팩터링 후 재통과. / 선행 T008

## Phase 2: US1 이력서 홈 (P1)

- [ ] T010 [US1] Red: `tests/e2e/home.spec.mjs` + 원고 fixture(plan.md 테스트 전략의 덮어쓰기 빌드) — (a) 읽는 순서: nav → `h1` 이름 → 연락처 → 두 PDF 버튼 → 소개 → 경력 → 대표 프로젝트 → 기술/활동/학력/자격, (b) `(더미)` 연락처 4개가 `a` 요소가 아님, (c) `resume-real` fixture에서 `mailto:`·https 링크, (d) `activities` 제거 fixture에서 섹션 없음, (e) 대표 프로젝트 제목·요약이 프로젝트 Markdown에서 오고 순서는 `featured_project_ids`, (f) 제목 접두사: `sample-no-prefix` fixture(sample: true, 원고 제목에 접두사 없음)에서 `(더미) ` 1회, `sample-with-prefix` fixture에서 1회(중복 없음), `real-project` fixture(sample 없음, 대표 ID 교체)에서 0회, (g) `main#resume` 존재와 블록 ID 목록(data-model §3) 일치, (h) 메뉴 순서·`aria-current` 홈. 기대 실패: 페이지 미구현으로 요소 없음.
  - FR-002·004·005·010·011·012·031, US1 AS1·3·4, US2 AS2, SC-004 / 선행 T003·T004·T008
- [ ] T011 [US1] Green: `_layouts/default.html`(`body[data-public-base]` 포함), `_includes/nav.html`·`dummy-text.html`·`contact-link.html`·`project-title.html`, `docs/index.html`(블록 ID·`.print-lead`·`[data-screen-only]` 표시)을 구현해 T010 통과. 시각 스타일 없이 구조만. / 선행 T010
- [ ] T012 [US1] [pending_design] Red: `tests/e2e/responsive.spec.mjs`(홈부터 시작, T015·T017에서 페이지 추가) — 홈 360·768·1280px에서 `document.documentElement.scrollWidth <= clientWidth`, 경력 날짜가 640px 이하에서 제목 위(박스 y 비교)·초과에서 왼쪽 열(x 비교), 메뉴 세 항목 2줄 이내, 포커스 링 가시(`:focus-visible` outline 폭 > 0). 기대 실패: CSS 없음 → 날짜 열 배치 assert 실패.
  - FR-060·061, US1 AS2 / 선행 T011, 디자인 원본(시각 값)
- [ ] T013 [US1] [pending_design] Green: `docs/assets/site.css`(`:root` 토큰, @font-face `./fonts/PretendardVariable.woff2`, 메뉴·프로필·경력 그리드·반응형)를 디자인 원본 값으로 구현해 T012 통과. / 선행 T012·T005
- [ ] T014 [US1] 회귀: `npm test` + `home`·`responsive` E2E 전체 통과, 360/768/1280 캡처를 evidence에 저장해 디자인 원본과 대조. / 선행 T013

## Phase 3: US2 프로젝트·US3 자기소개서

- [ ] T015 [P] [US2] Red: `tests/e2e/projects.spec.mjs` — 목록 카드 수·순서=`featured_project_ids`, 카드에 제목·요약·상세 링크, 상세 직접 진입 시 프로젝트 메뉴 `aria-current`, 상세 제목 1회(본문 H1 중복 없음), T010의 접두사 fixture 3종을 목록·상세에도 적용, 빈 `featured_project_ids` fixture에서 빈 상태 문구. 기대 실패: 목록 템플릿·`project` 레이아웃 없음. (세 폭 반응형은 T051)
  - FR-001·002·005·006·010·060, US2 AS1~4, SC-002·004 / 선행 T011
- [ ] T016 [US2] Green: `docs/projects/index.html`, `_layouts/project.html`(제목→요약→본문, 메타 stack·llm_topics, 선택 필드 조건부, 표·코드 블록 자체 스크롤)의 정적 구조를 구현한다(시각 스타일 없음, 디자인 비의존). / 선행 T015
- [ ] T051 [US2] [pending_design] Red→Green: `responsive.spec.mjs`에 목록·상세(긴 링크·표·코드 블록 fixture 포함) 360·768·1280px 가로 넘침 없음·메뉴 2줄 이내를 추가(Red: 카드·상세 스타일 없음으로 표·긴 링크 넘침 실패) → site.css 카드·상세 스타일을 디자인 원본 값으로 구현해 통과.
  - FR-060, US2 AS4, SC-002 / 선행 T016·T013, 디자인 원본
- [ ] T017 [P] [US3] Red: `tests/e2e/about.spec.mjs` + responsive 확장 — `/blueseo-resume/about/` 직접 진입, 메뉴 활성, `h2` 네 개 순서, 본문 최대폭 40rem 이하(1280px), 360·768·1280px 가로 넘침 없음·메뉴 2줄 이내. 기대 실패: 자기소개서 전용 본문 폭 규칙이 없어 공통 48rem 폭으로 표시되는 assert 실패. (예시 문단 `(더미)` 시작·직접 진입은 T003·T011 이후 이미 통과하는 특성화 검사로 같은 파일에 두되 Red로 세지 않는다.)
  - FR-001·002·007·011·060, US3 AS1·2 / 선행 T013
- [ ] T018 [US3] Green: 자기소개서 본문 폭(40rem)·절 간격 스타일과 필요 시 `page-about` 레이아웃 클래스. / 선행 T017
- [ ] T019 [US2][US3] 회귀: 단위·E2E 전체 통과. 네 페이지 × 세 폭 12조합의 가로 넘침·메뉴 줄 수 결과표와 캡처를 evidence에 기록(SC-002). / 선행 T051·T018

## Phase 4: US7-a 원고 검사 (PR 실패 조건)

- [ ] T020 [P] [US7] Red: `tests/unit/check-content.test.mjs` + fixtures(`missing-id/`, `duplicate-id/`, `ok/`, `planning-copy/`) — 없는 대표 ID·중복 대표 ID·중복 프로젝트 `id`에서 실패 결과와 해당 ID, 정상에서 통과, `(더미)` 목록이 원고 파일(`_data/resume.yml`, `about.md`, `projects/*.md`)만 대상으로 파일·위치·문구를 포함(YAML은 `profile.contact.email` 형식 경로, Markdown은 줄 번호), `planning-copy`(기획 폴더 안의 `(더미)` 문자열)는 보고하지 않음. 기대 실패: 모듈 없음 후 판정 함수 assert 실패.
  - FR-053·054, US7 AS4·5, SC-006 / 선행 T004
- [ ] T021 [US7] Green: `scripts/check-content.mjs`(yaml 파서, front matter 파싱, 원고 파일 목록 고정, 종료 코드, `$GITHUB_STEP_SUMMARY` 표). / 선행 T020
- [ ] T022 [P] [US7] Red: `tests/unit/check-links.test.mjs` + fixture `_site`(`broken-link/`, `unprefixed-asset/`, `missing-fragment-same-page/`, `missing-fragment-other-page/`, `public-absolute-missing/`, `planning-leak-dir/`, `ok/`) + 임시 Jekyll 소스 사본 시험(front matter·`permalink: /leak-test/`·본문 표식을 가진 기획 문서: exclude 해제 빌드 → 실패, exclude 복구 빌드 → 통과. 빌드가 필요하므로 이 사례는 T048 이후 T024에서 실행) — 각 실패 사례에서 원본 페이지·속성·대상·이유(`missing`/`unprefixed`/`missing-fragment`/`planning-leak`) 보고, 정상 통과, 외부 호스트 링크 무시. 기대 실패: 모듈 없음 후 assert 실패.
  - FR-003·052·056, US7 AS3, SC-001·006 / 선행 T001
- [ ] T023 [US7] Green: `scripts/check-links.mjs`(`node-html-parser`, `href`/`src`/`srcset` 수집, 공개 URL 기준 해석, 디렉터리 해석, 퍼센트 인코딩 해제, 조각 식별자 대상 `id`/`name` 확인, 기획 표식 검사). / 선행 T022
- [ ] T024 [US7] 회귀: fixture 실패·통과 재확인 + 임시 소스 사본의 permalink 누출 시험(해제 실패·복구 통과) + 실제 빌드 `_site`에서 기획 폴더 제외(`planning-leak` 0건) 확인. 다운로드 링크를 포함한 실제 사이트 전체 링크 검사는 PDF가 생기는 T029에서 한다. / 선행 T021·T023·T011(디자인 비의존)

## Phase 5: US4 기본 PDF (P1)

- [ ] T025 [US4] Red: `tests/e2e/print-default.spec.mjs` — `page.emulateMedia({ media: 'print' })`에서 nav·버튼·편집기 `display:none`, A4는 PDF 페이지 크기(595×842pt ±2)로, 사방 14mm 여백은 (1) 인쇄 에뮬레이션 문서의 `CSSPageRule`에서 margin-top·right·bottom·left 선언값이 각각 14mm이고 (2) 통제된 fixture(`print-margin`: 네 모서리에 닿도록 배치한 전폭·전고 테두리 블록)의 PDF에서 테두리 텍스트 표식의 좌·우·상·하 가장자리 거리가 각각 39.7pt ±1.5인지로 확인, `.print-lead` `break-inside: avoid`, 긴 제목 fixture(`resume-long`)에서 제목과 첫 불릿이 같은 페이지(PDF 페이지별 텍스트로 확인). 기대 실패: print.css 없음.
  - FR-030, US4 AS1, Edge Case 1 / 선행 T011·T008(구조 기준, 디자인 비의존. 디자인 값 대조는 T036)
- [ ] T026 [US4] Green: `docs/assets/print.css`(`@media print`, `@page`, 숨김, `.print-lead`, 흰 배경·진한 글자, 날짜 정렬)의 구조 규칙. 글자 크기 등 세부 시각 값은 디자인 원본 수신 후 T036에서 적용·대조. / 선행 T025
- [ ] T027 [P] [US4] Red: `tests/unit/pdf-links.test.mjs` — `toPublicUrl`: 로컬 `http://127.0.0.1:4173/blueseo-resume/x/` → `https://seoyoung-like.github.io/blueseo-resume/x/`, 상대 경로 해석, 외부 링크·`mailto:` 유지. `tests/unit/verify-pdf.test.mjs` — fixture(HTML+PDF 쌍): 정상(인쇄 대상 범위 밖의 다운로드 링크·PDF 버튼이 HTML에 있어도 통과), 본문 한 문단 누락, 한글 누락, 링크 주석 0개, localhost 링크, 잘못된 접두사(`/resume/`), 연락처 링크 변경 미반영, Letter 크기 페이지 포함 → FR-022 a~d 판정. URL 표기 두 방식(`--url-notation none|append`): `append` 정상(각 링크 텍스트 뒤 ` (<url>)` 병기), `append`에서 병기 누락, 본문에 같은 URL 문자열이 원래 있는 정상 fixture(DOM 위치 기반 기대 텍스트로 구별). 기대 실패: 함수 없음.
  - FR-021·022, US4 AS2·3, SC-003 / 선행 T001
- [ ] T028 [US4] Green: `docs/assets/print-layout.js#toPublicUrl`(Node·브라우저 공용 ES module), `scripts/build-pdf.mjs`(새 컨텍스트, `document.fonts.ready`, 링크 재작성, `page.pdf` A4·preferCSSPageSize·printBackground), `scripts/verify-pdf.mjs`(정규화 본문 비교, 링크 집합 비교, 크기, `--url-notation none|append` 두 방식 지원 — 실제 선택 적용은 T036). 홈의 **기본 PDF 다운로드** 링크 `{{ '/resume.pdf' | relative_url }}`. / 선행 T026·T027
- [ ] T029 [US4] 회귀: 빌드 → 서빙 → PDF → 검증 → **실제 사이트 전체 링크 검사**(다운로드 링크 포함) 통과. 원고 문장 한 줄과 연락처 하나를 바꾼 빌드에서 웹·PDF 모두 반영(US4 AS2, SC-003, planning/04 시나리오 5). 제목 접두사 fixture 3종(`sample-no-prefix`·`sample-with-prefix`·`real-project`)의 기본 PDF 제목 `(더미) ` 횟수 1·1·0(SC-004). 저장본을 주입한 컨텍스트와 무관하게 PDF 동일(AS5). / 선행 T028·T024·T016(목록·상세 경로가 있어야 전체 링크 검사 가능)

## Phase 6: US5·US6 인쇄 편집 (P1/P2)

- [ ] T030 [P] [US5][US6] Red: `tests/unit/print-layout.test.mjs` — `step(0,+1)=2`, `step(24,+1)=24`, `step(0,-1)=0`, 13회 증가 24에서 정지, `storageKey('/blueseo-resume')='resume-print-layout:v1:/blueseo-resume/'`, `storageKey('')='resume-print-layout:v1:/'`, `parseStored` 손상 4종(비JSON·비객체·version 2·blocks 배열) → 기본, 블록 단위 오류 4종(25·홀수·문자열·startNewPage 'yes') → 해당 블록 기본, `savedAt` 누락·잘못된 문자열 → 유효 블록 복원 + `savedAt: null`, 없는 ID 무시, `serialize` 형식, 첫 블록 나눔 무시 규칙. 기대 실패: 모듈 없음 후 assert.
  - FR-031·034·040·041, US5 AS2·3·6, US6 AS2·3 / 선행 T028(같은 모듈 파일)
  - `savedAt` 사례: 누락, 숫자, 임의 문자열, 해석 가능하지만 ISO 형식이 아닌 `Thu, 10 Dec 2026 12:00:00 GMT`, 형식은 맞지만 존재하지 않는 날짜 `2026-02-30T12:00:00.000Z`(왕복 `toISOString()` 불일치) → 모두 유효 블록 복원 + `savedAt: null`, `serialize`는 `toISOString()` 형식만 출력.
- [ ] T031 [US5][US6] Green: `docs/assets/print-layout.js` 순수 함수 구현. / 선행 T030
- [ ] T032 [US5] Red(디자인 비의존 행동): `tests/e2e/print-editor.spec.mjs` — 열기(복사본 표시, 복사본 내 `id` 중복 0, 편집 영역 제목으로 포커스), 복사본 내부 링크가 공개 URL, 블록 선택 목록 이름·값, 추가 여백: 같은 뷰포트에서 모든 값 0인 편집 복사본을 기준본으로, 나눔 없는 블록에 8mm 지정 시 그 블록 첫 본문(제목 줄)과 이후 블록이 기준본보다 8mm(±0.5mm) 아래·이전 블록 위치 동일, 24/0 한계, 수동 나눔은 별도 사례(`.pe-break` 적용·인쇄 에뮬레이션 PDF에서 새 페이지 시작), 새 페이지 토글의 화면 표시, 첫 블록 나눔 안내, 임시저장 → 새로고침 → 복원·**저장됨 · 시각**, 저장 후 변경 → **저장되지 않은 변경**, 닫기→재열기 탭 값 유지, 닫기/Esc 후 **PDF로 저장** 포커스, 초기화 후 재열기 기본, 순서 바꾼 원고 fixture 복원, 키보드만으로 전 조작. 인쇄: `window.print` 스텁으로 호출 시점 `body.print-editing`과 적용값 확인, 반환(취소 모사) 후 편집 상태 유지. 기대 실패: 편집기 없음.
  - FR-032~036·040~042·061, US5 AS1~9 / 선행 T031·T026 (디자인 원본 불필요: T025·T026이 T011 구조 기준이므로 T032~T035는 디자인 수신 전 실행 가능)
- [ ] T034 [US6] Red(T033 전에 작성): `tests/e2e/print-editor-resilience.spec.mjs` — `addInitScript`로 (1) `window.localStorage` 속성 접근 자체가 예외(`Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError') } })`), (2) getItem/setItem/removeItem 예외를 각각 주입 시 기본 배치·저장 실패 상태·조절·인쇄 계속, 손상 저장값 주입 시 기본 배치·콘솔 오류 없음, 블록 단위 오류 부분 복원, `savedAt` 손상 시 시각 없는 **저장됨**, 초기화 시 removeItem 예외에도 기본 배치+실패 상태, JS 비활성 컨텍스트에서 세 페이지 본문·메뉴 표시·**PDF로 저장** 미표시·**기본 PDF 다운로드** 표시. 기대 실패: 편집기 없음 → 열기 단계 실패(기본 PDF 다운로드·JS 비활성 본문 표시는 특성화 검사).
  - FR-041~044, US6 AS1~4 / 선행 T031·T016(세 페이지 열람 확인용)
- [ ] T033 [US5][US6] Green: `_includes/print-editor.html`(편집 영역 마크업, `aria-live` 상태), `docs/assets/print-editor.js`(DOM 연결, 저장 어댑터 try/catch, 링크 재작성, `--pe-extra`·`.pe-break`), site.css·print.css의 편집 화면·`body.print-editing` 규칙(구조 수준). T032·T034 모두 통과. / 선행 T032·T034
- [ ] T035 [US5][US6] 리팩터링: 편집기 모듈 정리(상태 전이 data-model §5와 일치), T032·T034 재통과. / 선행 T033
- [ ] T049 [US5] [pending_design] Red→Green: 디자인 옵션 1(편집기 형태, O-07) 확정 후 형태별 동작 — 오버레이면 배경 비활성(`inert`)·포커스 가둠, 패널이면 본문 대체 시 스크롤 위치 — 을 `print-editor.spec.mjs`에 추가(Red: 형태별 규칙 미구현으로 실패) 후 구현·시각 값 적용, 디자인 원본과 캡처 대조. / 선행 T035, 디자인 원본
- [ ] T036 [US5][US6] 회귀: 단위·E2E 전체, 기본 PDF(T029) 재실행해 편집기 추가 후에도 기본 PDF 무변화(편집 UI 미포함, 개인 배치 미적용). 디자인 원본의 인쇄 세부 값과 옵션 3(URL 표기) 선택 적용·대조(`verify-pdf --url-notation` 설정). 자동 편집 PDF: 편집기를 열고 복사본의 블록 하나에만 **새 페이지에서 시작**을 지정한 뒤 실제 **인쇄 / PDF 저장** 버튼을 누르고(`window.print`는 호출 기록 스텁, `afterprint` 미발생으로 `body.print-editing` 유지) 그 상태에서 `page.pdf`를 생성한다. 같은 PDF에서 (1) 지정 블록이 새 페이지 첫 줄에서 시작(공개 원본 출력이면 나타나지 않는 복사본 전용 나눔), (2) 본문이 한 번만 나옴(원본+복사본 중복 없음)을 먼저 확인한 뒤 제목 접두사 fixture 3종의 `(더미) ` 횟수 1·1·0을 검사한다(SC-004). / 선행 T049

## Phase 7: US7-b 원고 편집 경로·PR 검사·배포

- [ ] T037 [P] [US7] Red: `tests/unit/capture-list.test.mjs` — 캡처 대상(홈·목록·상세 1편·자기소개서), 파일명 `360-{home,projects,project-detail,about}.png`, 뷰포트 360px, 존재 확인 함수: 상세 원고가 있으면 4장 필수, 상세 원고와 `featured_project_ids`가 모두 비면 3장+생략 사유 허용, 대표 ID는 있는데 상세가 없으면(검사 실패 사례) 캡처 단계도 실패. 기대 실패: 모듈 없음.
  - FR-051·053, US7 AS2·4 / 선행 T019
- [ ] T038 [US7] Green: `scripts/capture-mobile.mjs`(출력 `captures/`, T037 규칙의 필수 장수 미달이면 종료 코드 1). / 선행 T037
- [ ] T039 [US7] README 갱신: **이력서 수정 / 자기소개서 수정 / 프로젝트 추가** 경로 표(정본 `docs/` 경로), 편집 브랜치 → PR → Actions 산출물(`site`, `resume-pdf`, `mobile-captures` 이름과 압축 안 파일명)·요약 확인 → `main` 반영 흐름, `github.dev`(`.` 키), `sample: true`·`(더미)`·대표 ID 교체 방법, 검사 실패 사유별 수정 방법. 기존 README의 사용자 문장은 보존하고 필요한 부분만 갱신.
  - FR-050, US7 AS1 / TDD 비해당(문서) / 검증: README의 모든 저장소 상대 링크 대상 파일 존재 확인 / 선행 T024·T028
- [ ] T040 [US7] 조사: `actions/configure-pages`가 `pull_request` 이벤트에서 `base_path`를 반환하는지, Pages가 아직 비활성인 저장소에서 PR·수동 실행이 실패하지 않는지 공식 문서로 확인하고 plan.md §5에 결과 반영. / 선행 없음 / 차단 T041
- [ ] T050 [US7] Red: `tests/unit/workflow.test.mjs` — `.github/workflows/site.yml`을 yaml로 읽어 plan.md §5 이벤트 표를 단언: 트리거 3종, build 출력 `is_deploy` 식, Pages 업로드·`deploy`가 `is_deploy == 'true'`, PR 업로드 3종(`site`·`resume-pdf`·`mobile-captures`)·캡처 단계·`deploy-dry-run`이 `is_deploy != 'true'`(이벤트 이름 조건 없음), main 외 브랜치 수동 실행에서 `is_deploy`가 false가 되는 식, `deploy`/`deploy-dry-run` 모두 `needs: build`, deploy job 권한·environment, 동시성 그룹. 기대 실패: 워크플로 파일 없음.
  - FR-051·055, US7 AS2·6, SC-007 / 선행 T040
- [ ] T041 [US7] Green: `.github/workflows/site.yml` 작성(plan.md §5)으로 T050 통과. / 선행 T050·T036·T038
- [ ] T042 [US7] 워크플로 실행 증거(원격 push·PR 생성은 사용자 확인 O-06 후): (a) 정상 원고 한 줄 변경 PR → 성공·산출물 3종(캡처 4장)·`(더미)` 요약·`deploy-dry-run` **실행**, (b) 깨진 내부 링크 → build 실패, (c) 없는 대표 ID → build 실패, (d) `verify-pdf` 실패 주입 → build 실패·`deploy-dry-run` **건너뜀**(a와 대비해 SC-007 증거). `main`에는 실패 주입을 하지 않는다. main 수동 재배포(D-09 운영 선택)는 첫 배포 후 필요 시 확인하며 필수 증거가 아니다.
  - FR-051~055, US7 AS2~6, SC-006·007 / 선행 T041, 사용자 허락
- [ ] T043 [US7] 회귀: T006 환경에서 로컬 전체(`npm test`, 빌드, PDF, 검증, 검사, E2E, 캡처) 통과 + 정상 PR 재실행 통과. / 선행 T042

## Phase 8: 수동 검수·배포 관문 (개발QA·배포QA 인계)

- [ ] T044 Windows Chrome·Edge **각각** 수동 PDF 점검(quickstart.md §3). 필수 항목은 브라우저마다 모두 "통과"여야 하며, 실패·미확인 항목은 원인 수정 후 해당 브라우저에서 재검수한다. 포함: quickstart §3의 기준본(모든 값 0 편집 PDF) 대비 여백 사례(A만 8mm: A 첫 본문과 이후 블록 8mm 아래, 이전 블록 동일)와 나눔 사례(B만 새 페이지) 개별 판정, 둘을 함께 저장한 조합 복원 확인, 맨 앞·불필요 빈 장 없음, 한글 복사, 두 PDF의 링크 대상 목록이 같은 공개 주소, 제목+첫 본문, 인쇄 취소 후 상태, 두 PDF의 `(더미)` 접두사, 기본 PDF와 웹 원고 일치. 브라우저 버전·OS 빌드 기록.
  - FR-021·030~036, SC-004·005 / 비해당(수동) / 선행 T043
- [ ] T045 Safari·Firefox(가능 시)·iOS Safari·Android Chrome 열람 점검(quickstart §4). 미보유 기기는 "미확인"으로 기록(배포 차단 아님, 보고에 명시). / 선행 T043
- [ ] T046 배포 관문(사용자 확인 필요). 순서: (1) T044 두 브라우저 필수 항목 전부 통과 확인, (2) 공개 원고에 남은 `(더미)` 위치 목록을 제시하고 O-02 결정을 받음, (3) O-01(Pages Source를 **GitHub Actions**로 설정) 승인, (4) 이후에만 `main` 반영·첫 배포 실행. 어느 단계든 미충족이면 공개 동작을 하지 않는다. / 선행 T044·T045
- [ ] T047 배포 후 확인: 실제 주소에서 세 페이지·상세 직접 진입, CSS·글꼴·이미지, 메뉴, **기본 PDF 다운로드**, 두 PDF 안의 상세 링크가 배포된 상세 페이지로 열림, 인쇄 편집 열기·저장 복원(quickstart §5). / 선행 T046

---

## 요구 → 작업 연결

| 요구 | 작업 |
|---|---|
| FR-001~003 | T002, T007~T009, T010~T011, T015~T018, T022~T024, T029, T047 |
| FR-004~007 | T003, T004, T010~T011, T015~T018 |
| FR-010~012 | T010~T011, T015~T016, T017, T044 |
| FR-020~023 | T025~T029, T036, T044 |
| FR-030~036 | T025~T026, T030~T036, T049, T044 |
| FR-040~044 | T030~T035 |
| FR-050~056 | T002, T020~T024, T029, T037~T043, T048, T050 |
| FR-060~063 | T012~T019, T051, T032, T049, 전 Red/Green 작업 |
| SC-001 | T024, T029, T047 |
| SC-002 | T012~T019, T051 |
| SC-003 | T027~T029 |
| SC-004 | T010, T015, T029, T036, T044 |
| SC-005 | T032~T036, T044 |
| SC-006 | T020~T024, T042 |
| SC-007 | T050, T041, T042 |

## 의존 순서

Phase 0(T001 → {T006 → T048} ∥ T002 → T003 → T004(T048·T003 이후), T005는 디자인 자산 후) → 1 → 2(US1) → 3(US2·US3) → 4(검사) → 5(US4 기본 PDF) → 6(US5·US6 인쇄 편집) → 7(PR·배포 워크플로) → 8(수동·배포 관문). AGENTS.md의 "원고와 페이지 → 기본 PDF → 인쇄 편집 → 배포" 순서와 같다. `[pending_design]` 작업은 디자인 원본(design-brief §수신 조건) 수신 전 시각 값과 형태별 동작을 확정하지 않는다. 디자인 비의존 경로: T011 → T015·T016(목록·상세 정적 구조) → T020~T024 → T025~T029 → T030~T035는 디자인 수신 전 진행 가능하다. T012·T013·T017~T019·T051·T049·T036은 디자인 값이 필요한 지점에서 합류한다.
