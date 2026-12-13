<!-- planning-doc-marker: blueseo-resume-planning -->
# Implementation Plan: GitHub Pages 이력서·포트폴리오 첫 버전

**Branch**: 미생성 | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md) | **Revision**: r4
**Input**: spec.md r4, `planning/04~07`(구현·검수 기준), `content-drafts/`, AGENTS.md

## Summary

`docs/`를 Jekyll 소스로 하는 정적 사이트를 만들고, 같은 커밋에서 Playwright Chromium으로 기본 A4 `resume.pdf`를 생성·검증해 하나의 Pages 아티팩트로 배포한다. 인쇄 편집기는 프레임워크 없는 브라우저 JavaScript이며, 순수 로직(저장본 검증·값 계산)과 DOM 연결을 분리해 Node 내장 테스트와 Playwright E2E로 TDD를 진행한다.

## Technical Context

| 항목 | 결정 | 근거 |
|---|---|---|
| 사이트 생성 | Jekyll 4.3 계열 + Liquid, `docs/` 소스 | planning/04 §1(확정), AGENTS.md |
| 의존성 고정 | 루트 `Gemfile`(`jekyll`, `webrick`) + `Gemfile.lock`, 루트 `package.json` + `package-lock.json`. `package-lock.json`은 T001(`npm install`), `Gemfile.lock`은 T006 환경 확정 후 T048(`bundle lock --add-platform x86_64-linux`)에서 최초 생성해 커밋 대상에 포함. 설치 검증은 새 클론 또는 격리된 임시 사본에서만 한다(작업 트리 정리 금지) | D-03(Jekyll 4.3·github-pages gem 미사용), D-11(잠금 파일 보관) |
| 스타일 | `docs/assets/site.css`, `docs/assets/print.css` | planning/04·05 |
| 인쇄 편집 | `docs/assets/print-editor.js`(DOM 연결) + `docs/assets/print-layout.js`(순수 로직, ES module) | D-05. 순수 로직을 Node에서 테스트 |
| 기본 PDF·캡처·E2E | Node 24 LTS 계열, `playwright`(Chromium), `@playwright/test` | planning/04 §3. 로컬 Node v24.18.0 확인 |
| 검사 스크립트 | Node ESM `scripts/*.mjs`, 의존 `yaml`, `node-html-parser`, `pdfjs-dist` | D-04. 로컬에 Ruby 없음 → Ruby 검사기 대신 Node |
| 단위 테스트 | `npm test` (= `node --test "tests/unit/**/*.test.mjs"`) | Node 내장, 추가 의존 없음. 글롭 형태는 테스트 0개에서도 종료 0(evidence/T001.md) |
| 배포 | `actions/upload-pages-artifact`, `actions/deploy-pages` | [GitHub Pages 커스텀 워크플로](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) |
| 대상 브라우저 | 출력: Windows Chrome·Edge. 열람: Safari·Firefox·iOS Safari·Android Chrome | planning/04 §4 |
| 제약 | JS 꺼져도 열람 가능, 저장소 차단에도 인쇄 가능, 비밀 값 없음 | planning/04 §4, 06 §2 |

로컬 환경 사실(2026-12-10 확인): Node v24.18.0·npm 11.19.0 있음, `ruby`/`bundle` 없음, Docker 실행 파일 PATH 있음. 로컬 Jekyll 빌드 수단은 O-03(Docker 공식 Ruby 이미지 권장 또는 Ruby 설치)이며 T006에서 확정한다. 개발 루프(T004 이후 빌드가 필요한 모든 작업과 T043 회귀)는 이 로컬 환경에서 수행하고, CI는 T041 이후의 추가 검증이다(CI 전용 개발 경로는 두지 않는다).

## Constitution Check

`.specify/memory/constitution.md` 없음(Spec Kit 미설치, README provider 기록 참조). 대신 AGENTS.md를 프로젝트 원칙으로 적용한다.

| AGENTS.md 원칙 | 계획 대응 |
|---|---|
| Jekyll·Liquid, `docs/_data/resume.yml`, 프로젝트별 Markdown, `docs/about.md` | 구조 절 |
| 메뉴 순서·상세 활성·`baseurl` | FR-002/003, T013·T014 |
| yowu 주, al-folio·Modern Resume 보조 | design-brief.md |
| `(더미)`·`sample: true` 규칙 | FR-010~012, `_includes/dummy-text.html`, T010·T011 |
| 기본 PDF와 인쇄 편집 분리 | FR-020~036 |
| 0~24mm·2mm, `data-print-block`, 경로별 `localStorage` | FR-031·040, data-model.md |
| 같은 커밋 빌드+PDF 한 아티팩트, 실패 시 배포 중단 | FR-055, `.github/workflows/site.yml` |
| 원고 → 기본 PDF → 인쇄 편집 → 배포 순서 | tasks.md Phase 순서 |
| 테스트 우선(사용자 SDD/TDD 요구) | 모든 행동 변경 T에 Red→Green→회귀 |

위반 없음.

## Project Structure

### 기획 문서

```text
docs/001-github-pages-resume/   # 이 기획 폴더. Jekyll exclude 대상(FR-056)
├── README.md  spec.md  plan.md  tasks.md  data-model.md  quickstart.md  design-brief.md  review-log.md
└── checklists/requirements.md
```

### 소스 코드(저장소 루트)

```text
Gemfile / Gemfile.lock                  # jekyll ~> 4.3, webrick
package.json / package-lock.json        # playwright, @playwright/test, yaml, node-html-parser, pdfjs-dist
playwright.config.mjs
.github/workflows/site.yml              # PR 검사 + main 배포(단일 워크플로)
scripts/
├── serve-site.mjs                      # _site를 /blueseo-resume/ 접두사로 서빙(로컬 HTTP)
├── build-pdf.mjs                       # resume.pdf 생성(공개 URL로 링크 재작성)
├── verify-pdf.mjs                      # FR-022 검증
├── check-content.mjs                   # 대표 ID 검사 + (더미) 위치 보고(FR-053/054)
├── check-links.mjs                     # _site 내부 링크·자산 검사 + 기획 폴더 누출 검사(FR-052/056)
└── capture-mobile.mjs                  # 360px 캡처(FR-051)
tests/
├── unit/                               # node --test: print-layout, check-content, check-links, verify-pdf 보조 함수
├── fixtures/                           # 깨진 링크 _site, 없는 ID 원고, 손상 저장본 등
└── e2e/                                # @playwright/test: 페이지·반응형·편집기·저장 복원
docs/
├── _config.yml                         # title, url, baseurl, exclude, defaults
├── _data/resume.yml                    # ← content-drafts/resume.yml
├── _layouts/default.html  project.html
├── _includes/nav.html  dummy-text.html  contact-link.html  project-title.html  print-editor.html
├── index.html                          # 홈: main#resume
├── projects/index.html                 # 목록
├── projects/sample-policy-rag.md       # ← content-drafts/projects/ (본문 H1 제거)
├── projects/sample-support-triage.md
├── about.md                            # ← content-drafts/about.md (permalink /about/)
└── assets/site.css  print.css  print-layout.js  print-editor.js  fonts/PretendardVariable.woff2  fonts/LICENSE.txt
README.md                               # 원고 편집 경로(FR-050)
```

**Structure Decision**(D-06): 단일 정적 사이트. 프로젝트 상세는 Jekyll 컬렉션 대신 `docs/projects/*.md` 페이지 + `layout: project`로 둔다. README의 **프로젝트 추가** 경로를 `docs/projects/`로 유지(planning/07 §3)하기 위함이다. 목록·대표 프로젝트는 `site.pages | where: "layout", "project"`에서 `featured_project_ids`로 고른다. front matter `id`는 일반 페이지에서 사용자 변수로 동작하는지 T004에서 확인하고, 충돌 시 `project_id`로 바꾸는 대안을 같은 작업에서 결정해 data-model.md를 갱신한다.

## 설계 상세

### 1. 경로와 `baseurl`

- `_config.yml`: `url: "https://seoyoung-like.github.io"`, `baseurl: "/blueseo-resume"`, `exclude`에 `"0*-*/"` 대신 명시 목록(`001-github-pages-resume/` 및 향후 `NNN-*` 기획 폴더, `.planning-number-lock`)을 둔다. CI는 정본과 같은 `--baseurl /blueseo-resume`를 사용한다.
- 템플릿의 모든 내부 링크는 `relative_url`/`absolute_url` 필터를 쓴다. `check-links.mjs`는 각 `href`/`src`/`srcset`(후보 경계는 WHATWG srcset 파싱: URL 안의 쉼표 유지)을 원본 페이지 URL 기준으로 공개 사이트 URL(`https://seoyoung-like.github.io/blueseo-resume/`)에 대해 해석한다. 결과가 공개 사이트 접두 아래면 내부 대상으로 보고 `_site` 파일로 매핑(디렉터리 → `index.html`)해 존재를 확인하고, 조각 식별자가 있으면 대상 HTML에 같은 `id`(또는 `name`)가 있는지 확인한다. 접두사 없는 루트 절대 경로(`/assets/...`)는 `unprefixed` 오류다. 다른 호스트는 외부로 무시한다.
- 기획 폴더 누출(FR-056): (1) `_site`에 `NNN-*` 디렉터리 존재, (2) `_site`의 어떤 파일이든 기획 표식 `planning-doc-marker: blueseo-resume-planning` 포함 → `planning-leak` 실패. 표식은 기획 폴더의 **정본 문서**(README·spec·plan·tasks·data-model·quickstart·design-brief·review-log·checklists/requirements)에만 넣는다(front matter가 있으면 그 뒤, 없으면 첫 줄 HTML 주석). `reviews/**`(고정 입력·원 응답·SHA256SUMS)는 수정하지 않는다 — 이 파일들은 front matter가 없어 경로가 바뀌지 않으므로 (1)로 검출된다. 다른 경로 출력은 임시 Jekyll 소스 사본(front matter + `permalink: /leak-test/` + 본문 표식을 가진 기획 문서)으로 시험한다: exclude 해제 빌드는 실패, exclude 복구 빌드는 통과.

### 2. 콘텐츠 렌더링 규칙

- `_includes/dummy-text.html`: 문자열 그대로 출력(`escape`). 접두사 판단은 `value | slice: 0, 4 == "(더미)"`.
- `_includes/contact-link.html`: 값이 `(더미)`로 시작하면 `<span>`, 아니면 `<a>`(email은 `mailto:`). 키 이름은 원고의 `github_url` 등 유지.
- `_includes/project-title.html`: `sample == true`이고 제목이 `(더미)`로 시작하지 않으면 `(더미) `를 붙인다. 원고 제목에 이미 있으면 그대로 둔다. 상세 레이아웃은 제목을 이 include로 한 번만 렌더링하고 본문 H1은 이관 때 제거한다.
- 빈 선택 섹션: `if resume.activities and resume.activities.size > 0` 형태로 감싼다.
- 홈 대표 프로젝트: 카드에 제목·summary·상세 링크. 기간·역할 필드는 원고에 없으므로 값이 있을 때만 표시(data-model의 선택 필드).

### 3. 인쇄 블록과 편집기

- `data-print-block` 규칙: 프로필 `profile`, 소개 `summary`, 경력 `exp-<experience.id>`, 대표 프로젝트 `proj-<project.id>`, 섹션 `section-skills|activities|education|certifications`. 홈 템플릿이 생성하며 인덱스를 쓰지 않는다.
- `.print-lead`: 경력·프로젝트 블록의 제목 줄 + 첫 기여/요약 한 줄을 감싼다.
- 추가 여백(D-12): 기본 간격(CSS의 블록 margin)은 그대로 두고, 블록에 `--pe-extra: <mm>mm`를 지정해 `[data-print-block]::before { content:''; display:block; height: var(--pe-extra, 0mm); }`로 더한다. 측정 기준본은 같은 폭·같은 브라우저에서 모든 값이 0인 편집 복사본이다(spec US5 AS2, T032, T044 공통). 8mm면 선택 블록의 첫 본문(제목 줄)과 그 뒤 블록이 기준본보다 8mm 아래로 이동한다(나눔 없는 사례). 수동 페이지 나눔은 별도 사례로 확인한다. 수동 나눔은 `.pe-break { break-before: page }`.
- `print-layout.js`(순수): `clampSpace(mm)`, `step(mm, ±1)`, `parseStored(json) → {ok, layout, droppedIds}`, `serialize(layout, now)`, `applyFirstBlockRule(order, layout)`, `storageKey(baseurl)`. DOM·`localStorage`에 직접 접근하지 않는다.
- `print-editor.js`(DOM): 버튼 표시(JS 동작 시에만 `hidden` 해제), 복사본 생성(`cloneNode(true)` 후 모든 `[id]` 제거 또는 `pe-` 접두, 내부 링크 `href`를 `body[data-public-base]`(= `site.url + site.baseurl + '/'`) 기준 절대 URL로 재작성 — 기본 PDF의 `rewriteLinks`와 같은 순수 함수 `print-layout.js#toPublicUrl` 사용), 블록 목록 구성, 값 적용(`style.setProperty('--pe-extra', mm + 'mm')`, `.pe-break` 클래스), 상태 표시, `localStorage` 접근을 `try/catch`로 감싼 저장 어댑터, `window.print()` 호출 전 `body.print-editing` 클래스 지정과 `afterprint`에서 유지, 닫기 시 포커스 복귀, Esc 처리.
- 탭 내 편집 중 상태는 모듈 변수로 유지(닫기→열기 시 재사용), 새로고침 시 저장본에서 복원.
- `print.css`: 기본 `@page { size: A4 portrait; margin: 14mm }`. `body.print-editing`일 때는 공개 `main#resume`을 숨기고 편집 복사본만 출력. 편집 UI·나눔 표시 `display:none`.

### 4. 기본 PDF 파이프라인

1. `bundle exec jekyll build --source docs --destination _site --baseurl "<base_path>"`.
2. `node scripts/serve-site.mjs --root _site --prefix /blueseo-resume/ --port 4173 &`.
3. `node scripts/build-pdf.mjs --url http://127.0.0.1:4173/blueseo-resume/ --public https://seoyoung-like.github.io/blueseo-resume/ --out _site/resume.pdf`: 새 브라우저 컨텍스트(저장소 비어 있음) → `document.fonts.ready` 대기 → `a[href]`의 로컬 origin을 공개 URL로 치환 → `page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true })`.
4. `node scripts/verify-pdf.mjs --pdf _site/resume.pdf --html _site/index.html --public <공개 URL>`: `pdfjs-dist`로 모든 페이지 크기(595×842pt ±2), 텍스트, 링크 주석 추출. 인쇄 대상 범위(홈 `main#resume`에서 `[data-screen-only]` 제거 — 두 PDF 버튼·다운로드 링크·편집기는 모두 이 속성을 가진다)의 텍스트를 공백·줄바꿈 정규화해 PDF 텍스트(같은 정규화)와 비교하고, 같은 범위의 `a[href]`를 공개 URL로 해석한 기대 집합과 PDF 링크 집합을 비교한다(FR-022 c·d). 디자인 옵션 3에서 URL 병기를 고르면 print.css `a::after { content: " (" attr(href) ")" }`로만 표시한다. 검증기는 표기 방식 인자(`--url-notation none|append`)를 받아, `append`이면 원본 DOM의 각 링크 텍스트 바로 뒤에 ` (<url>)`을 삽입한 기대 텍스트를 만들어 비교한다(PDF 문자열 제거 방식 금지 — 본문에 같은 URL이 원래 있어도 구별). 두 방식은 T027·T028 fixture로 미리 검증하고, 실제 선택의 적용은 디자인 결정 후 T036에서 한다.
5. `check-links.mjs`는 PDF 생성 후 실행해 다운로드 링크 `resume.pdf`까지 포함한 실제 사이트 전체를 검사한다(T029). `check-content.mjs`는 원고 파일만 입력으로 받아 요약을 `$GITHUB_STEP_SUMMARY`에 기록한다.

### 5. 워크플로 `.github/workflows/site.yml` (D-09)

트리거: `pull_request`(main 대상), `push`(main), `workflow_dispatch`. 이벤트별 생성물과 후속 작업:

| 이벤트 | build job 생성물 | 업로드 | 후속 job |
|---|---|---|---|
| `pull_request` | `_site`, `_site/resume.pdf`, `captures/360-{home,projects,project-detail,about}.png`(상세 원고가 있으면 4장, 상세 원고와 대표 ID가 모두 없으면 3장+생략 사유 — 존재 확인 단계 포함), 검사 요약 | `actions/upload-artifact`: `site`(= `_site`), `resume-pdf`(안에 `resume.pdf`), `mobile-captures`(안에 `360-*.png`) | `deploy-dry-run`(`needs: build`, `if: needs.build.outputs.is_deploy != 'true'`, 배포 대신 "would deploy" 기록) |
| `push` main | `_site`(+`resume.pdf`), 검사 요약 | `actions/upload-pages-artifact` | `deploy`(`needs: build`, `actions/deploy-pages`) |
| `workflow_dispatch` main (운영 선택 D-09) | push와 같음 | push와 같음 | push와 같음 |
| `workflow_dispatch` main 외 브랜치 | PR과 같음(캡처 포함) | PR과 같음 | `deploy-dry-run`만 실행, `deploy` 건너뜀 |

- 배포 여부는 한 곳에서 계산한다(2026-12-13 BATCH-007 B7-F-001 정정). Actions 식의 `==`는 문자열 대소문자를 무시하므로(`refs/heads/Main == refs/heads/main`이 참) 식으로 판정하지 않는다. 첫 job `mode`가 `node scripts/deploy-mode.mjs`로 런너 기본 환경 변수 `GITHUB_EVENT_NAME`·`GITHUB_REF`를 정확(대소문자 구별) 비교해 `is_deploy`를 쓴다: 이벤트가 `push` 또는 `workflow_dispatch`이고 ref가 정확히 `refs/heads/main`일 때만 `true`. `refs/heads/Main`·`refs/heads/Mᴀin` 같은 유사 브랜치, main 외 수동 실행, 태그, PR은 `false`. `build`는 `needs: mode`이고 출력 `is_deploy`로 그 값을 그대로 전달한다. Pages 아티팩트 업로드와 `deploy`는 `is_deploy == 'true'`, PR/기타 업로드와 `deploy-dry-run`은 `is_deploy != 'true'`(이벤트 이름이 아닌 이 출력 하나로 판정). [식 비교 규칙](https://docs.github.com/en/actions/reference/workflows-and-actions/expressions) · [기본 환경 변수](https://docs.github.com/en/actions/reference/workflows-and-actions/variables#default-environment-variables)
- build 단계 순서: checkout → `ruby/setup-ruby`(bundler-cache, `Gemfile.lock` 사용) → `actions/setup-node`(npm cache) → `npm ci` → `npx playwright install --with-deps chromium` → 단위 테스트 → Jekyll 빌드 → PDF 생성·검증 → 링크·콘텐츠 검사 → E2E → 캡처(비배포) → 업로드.
- **T040 Pages 경로 조사.** `actions/configure-pages` v6.0.0은 현재 저장소의 Pages 정보를 조회한다. PR 이벤트에서도 조회 권한이 있고 Pages 사이트가 생성되어 있으면 공개 URL에서 `base_path`를 계산한다. Pages가 아직 없으면 조회가 404를 반환할 수 있고, 기본 `enablement: false`에서는 액션이 이 오류를 반환한다. PR과 수동 실행 모두 같은 조회 경로를 사용한다. [액션 조회 구현](https://github.com/actions/configure-pages/blob/v6.0.0/src/api-client.js) · [출력 구현](https://github.com/actions/configure-pages/blob/v6.0.0/src/output-pages-base-url.js) · [Pages 조회 API](https://docs.github.com/en/rest/pages/pages#get-a-apiname-pages-site)
- 이 저장소는 모든 빌드에서 `/blueseo-resume`를 사용한다. CI 빌드는 Pages API의 메타데이터 조회 없이 실행된다. 업로드된 `github-pages` 아티팩트를 배포하려면 O-01의 Pages Source 설정과 배포 job 권한이 필요하다. [Pages 배포 액션 계약](https://github.com/actions/deploy-pages#usage)
- `deploy`·`deploy-dry-run`은 같은 `needs: build` 구조라, build가 어느 단계에서든 실패하면 둘 다 건너뛴다. SC-007은 `deploy-dry-run`의 실행/건너뜀으로 증명한다(D-13).
- 권한: 최상위 `contents: read`, `deploy` job만 `pages: write`, `id-token: write`, `environment: github-pages`. 동시성(2026-12-13 B7-F-001 정정): 워크플로 수준 동시성을 두지 않고 판정 뒤 job 수준에서 `is_deploy`로 정한다. 워크플로 수준 식은 대소문자를 무시하고 동시성 그룹 이름도 대소문자를 구별하지 않아, 이전 `github.ref == 'refs/heads/main'` 분기는 `refs/heads/Main` 실행을 배포 그룹에 넣었다. 실제 배포만 `build`가 `group: pages-build`, `deploy`가 `group: pages`에 들어가며 둘 다 `cancel-in-progress: false`(빌드 순서대로 배포, 진행 중 배포 취소 없음). 비배포 `build`는 `group: check-${{ github.ref }}`, `cancel-in-progress: true`(PR의 ref는 `refs/pull/<번호>/merge`). 비배포 실행에서 건너뛰는 `deploy`의 그룹은 `no-deploy-<run_id>`라 대기 중인 실제 배포를 밀어내지 않는다. `mode`·`deploy-dry-run`에는 동시성이 없다. 업로드와 후속 job 판단은 `is_deploy` 하나만 쓴다. [워크플로 동시성](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) · [github 컨텍스트](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#github-context)
- 실패 시: build 실패 → deploy 미실행 → 마지막 성공 배포 유지(FR-055).

### 6. 오류·보안

- 원고는 신뢰된 작성자 입력이지만 Liquid 출력은 `escape` 적용(Markdown 본문 제외). 외부 링크는 `rel="noopener"`.
- 워크플로에 비밀 값 없음. 서드파티 액션은 GitHub 공식(`actions/*`)과 `ruby/setup-ruby`만 사용하고 버전 태그를 고정한다(커밋 SHA 고정 여부는 D-14 제안).
- `localStorage`에는 배치 숫자·불리언과 저장 시각만 저장한다(개인정보 없음). `savedAt`은 저장기가 `Date.prototype.toISOString()` 형식(`YYYY-MM-DDTHH:mm:ss.sssZ`)으로만 쓰고, 복원기는 같은 형식 정규식과 왕복 검사(`new Date(s).toISOString() === s`, 존재하지 않는 날짜 `2026-02-30T12:00:00.000Z` 거부)를 모두 통과해야 유효로 본다. 누락·다른 형식(RFC 1123 등 해석 가능한 문자열 포함)이면 유효 블록은 복원하고 시각 표시만 생략한다(D-08).

## 테스트 전략

| 층 | 도구 | 대상 | 실행 |
|---|---|---|---|
| 단위 | `npm test` (= `node --test "tests/unit/**/*.test.mjs"`) | print-layout 순수 함수, check-content/links 판정 함수, URL 재작성 | 로컬·CI(Ruby 불필요) |
| 빌드 산출물 | `check-links.mjs`, `check-content.mjs`, `verify-pdf.mjs` | `_site`, `resume.pdf` | CI(로컬은 O-03 해소 후) |
| E2E | `@playwright/test` | 메뉴·직접 진입·네 페이지×세 폭 반응형·`(더미)`·편집기·저장 복원·저장소 차단(`addInitScript`로 `localStorage` 예외 주입)·JS 비활성 | 로컬(T006 환경)·CI |
| 워크플로 | 실제 Actions 실행 | 이벤트별 생성물·조건, `deploy-dry-run` 실행/건너뜀 | 원격 push 허락(O-06) 후 |
| 수동 | quickstart.md 점검표 | Windows Chrome·Edge 실제 PDF, 인쇄 취소, 한글 복사, 링크, 빈 장, Safari·Firefox·모바일 열람 | 개발QA·배포QA |

원고 fixture(실제 링크 값, 섹션 생략, 긴 이력서, 빈 대표 ID, 순서 변경) 빌드 방식(T010 확정, 2026-12-13 Jekyll 4.3.4 실측): `scripts/build-sites.sh`가 Docker 컨테이너 안에서 `docs/`를 임시 폴더에 복사(기획 폴더 `NNN-*`·`.jekyll-cache` 제외)하고 `tests/fixtures/sites/<name>/`의 파일을 같은 상대 경로에 덮어써 같은 `baseurl`로 `_site-<name>/`에 빌드한다. 원고 데이터와 프로젝트 Markdown을 한 방식으로 바꿀 수 있어 `data_dir` 덮어쓰기 설정 대신 이 방식을 쓴다. 공개 원고 파일을 빼야 하는 fixture(예: 상세 원고가 전혀 없는 캡처 사례)는 `tests/fixtures/sites/<name>/.fixture-remove`에 docs 기준 상대 glob(`projects/*.md`)을 적어 덮어쓰기 전에 지우고, 빌드에 쓴 원고(`_data`·`about.md`·`projects/`)를 `_fixture-docs/<name>/`에 남겨 캡처 시험이 같은 원고로 검사기를 실행한다(2026-12-13 BATCH-007 B7-F-002). fixture마다 바꾼 파일과 원본과의 차이는 `tests/fixtures/README.md`와 각 사본 첫 줄 주석에 적는다. E2E는 Playwright `webServer`를 쓰지 않고 worker fixture(`tests/e2e/support/site.mjs`)가 `createSiteServer`를 `127.0.0.1` 빈 포트에 띄워 `_site`·`_site-<name>`을 서빙한다. 빌드 폴더가 없으면 준비 실패 메시지로 멈추며 이는 Red로 세지 않는다. 기대값은 시험이 원고(YAML·front matter)를 직접 읽어 만든다. 기획 누출 시험(T024)도 같은 스크립트의 fixture `leak-open`(설정 덮어쓰기 `exclude: []`)·`leak-closed`(원래 exclude)로 기획 문서(`permalink: /leak-test/`, 본문 표식)와 자리표시 `resume.pdf`를 넣어 빌드하고, 단위 시험 `check-links.test.mjs`가 두 결과를 검사한다(빌드가 없으면 그 시험만 skip). 원고 검사·링크 검사 단위 fixture는 각각 `tests/fixtures/content/`·`tests/fixtures/links/`에 둔다(2026-12-13 BATCH-004 확정).

Red 기준: 각 테스트는 구현 전 대상 모듈/요소 부재 또는 기대 값 불일치로 실패해야 하며, 설치·문법 오류는 Red로 세지 않는다.

## 부속 문서 판단

README.md의 applicability 표가 정본이다. data-model.md·quickstart.md·design-brief.md 작성, contracts/·research.md·traceability.md 생략(이유는 README).

## Complexity Tracking

| 항목 | 필요 이유 | 더 단순한 대안을 택하지 않은 이유 |
|---|---|---|
| Node 검사 스크립트 3종 | 링크·ID·더미 보고를 PR 실패/요약으로 분리 | html-proofer(Ruby)는 로컬 Ruby 부재로 TDD 루프가 CI 의존이 됨 |
| print-layout.js 분리 | 저장본 검증·범위 계산을 브라우저 없이 Red/Green | 단일 파일이면 E2E만으로 경계값 검증, 피드백 느림 |
