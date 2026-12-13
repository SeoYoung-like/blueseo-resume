# Implementation Plan: GitHub Pages 이력서·포트폴리오 첫 버전

**Branch**: 미생성 | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md) | **Revision**: r1
**Input**: spec.md r1, `planning/04~07`(구현·검수 기준), `content-drafts/`, AGENTS.md

## Summary

`docs/`를 Jekyll 소스로 하는 정적 사이트를 만들고, 같은 커밋에서 Playwright Chromium으로 기본 A4 `resume.pdf`를 생성·검증해 하나의 Pages 아티팩트로 배포한다. 인쇄 편집기는 프레임워크 없는 브라우저 JavaScript이며, 순수 로직(저장본 검증·값 계산)과 DOM 연결을 분리해 Node 내장 테스트와 Playwright E2E로 TDD를 진행한다.

## Technical Context

| 항목 | 결정 | 근거 |
|---|---|---|
| 사이트 생성 | Jekyll 4.3 계열 + Liquid, `docs/` 소스 | planning/04 §1(확정), AGENTS.md |
| 의존성 고정 | 루트 `Gemfile`(`jekyll`, `webrick`) + `Gemfile.lock`, 루트 `package.json` + `package-lock.json` | 결정 D-04(제안). Actions 빌드라 `github-pages` gem 불필요 |
| 스타일 | `docs/assets/site.css`, `docs/assets/print.css` | planning/04·05 |
| 인쇄 편집 | `docs/assets/print-editor.js`(DOM 연결) + `docs/assets/print-layout.js`(순수 로직, ES module) | 결정 D-05(제안). 순수 로직을 Node에서 테스트 |
| 기본 PDF·캡처·E2E | Node 24 LTS 계열, `playwright`(Chromium), `@playwright/test` | planning/04 §3. 로컬 Node v24.18.0 확인 |
| 검사 스크립트 | Node ESM `scripts/*.mjs`, 의존 `yaml`, `node-html-parser`, `pdfjs-dist` | 결정 D-06(제안). 로컬에 Ruby 없음 → Ruby 검사기 대신 Node |
| 단위 테스트 | `node --test tests/unit` | Node 내장, 추가 의존 없음 |
| 배포 | `actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages` | [GitHub Pages 커스텀 워크플로](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) |
| 대상 브라우저 | 출력: Windows Chrome·Edge. 열람: Safari·Firefox·iOS Safari·Android Chrome | planning/04 §4 |
| 제약 | JS 꺼져도 열람 가능, 저장소 차단에도 인쇄 가능, 비밀 값 없음 | planning/04 §4, 06 §2 |

로컬 환경 사실(2026-12-10 확인): Node v24.18.0·npm 11.19.0 있음, `ruby`/`bundle` 없음, Docker 실행 파일 PATH 있음. 로컬 Jekyll 빌드 수단은 미결 O-03이며 CI 빌드는 이에 의존하지 않는다.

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

**Structure Decision**: 단일 정적 사이트. 프로젝트 상세는 Jekyll 컬렉션 대신 `docs/projects/*.md` 페이지 + `layout: project`로 둔다. README의 **프로젝트 추가** 경로를 `docs/projects/`로 유지(planning/07 §3)하기 위함이다. 목록·대표 프로젝트는 `site.pages | where: "layout", "project"`에서 `featured_project_ids`로 고른다. front matter `id`는 일반 페이지에서 사용자 변수로 동작하는지 T004에서 확인하고, 충돌 시 `project_id`로 바꾸는 대안을 같은 작업에서 결정해 data-model.md를 갱신한다.

## 설계 상세

### 1. 경로와 `baseurl`

- `_config.yml`: `url: "https://seoyoung-like.github.io"`, `baseurl: "/blueseo-resume"`, `exclude`에 `"0*-*/"` 대신 명시 목록(`001-github-pages-resume/` 및 향후 `NNN-*` 기획 폴더, `.planning-number-lock`)을 둔다. CI는 `actions/configure-pages`의 `base_path`로 `--baseurl`을 넘겨 일치시킨다.
- 템플릿의 모든 내부 링크는 `relative_url`/`absolute_url` 필터를 쓴다. `check-links.mjs`가 `_site`의 `href`/`src` 중 `/blueseo-resume/`로 시작하거나 상대 경로인 대상을 파일 시스템에서 해석한다(디렉터리 → `index.html`). 접두사 없는 루트 절대 경로(`/assets/...`)는 오류로 보고한다.
- 기획 폴더 누출: `_site` 안에 `docs/NNN-*`에서 온 파일이 있으면 실패(FR-056).

### 2. 콘텐츠 렌더링 규칙

- `_includes/dummy-text.html`: 문자열 그대로 출력(`escape`). 접두사 판단은 `value | slice: 0, 4 == "(더미)"`.
- `_includes/contact-link.html`: 값이 `(더미)`로 시작하면 `<span>`, 아니면 `<a>`(email은 `mailto:`). 키 이름은 원고의 `github_url` 등 유지.
- `_includes/project-title.html`: `sample == true`이고 제목이 `(더미)`로 시작하지 않으면 `(더미) `를 붙인다. 원고 제목에 이미 있으면 그대로 둔다. 상세 레이아웃은 제목을 이 include로 한 번만 렌더링하고 본문 H1은 이관 때 제거한다.
- 빈 선택 섹션: `if resume.activities and resume.activities.size > 0` 형태로 감싼다.
- 홈 대표 프로젝트: 카드에 제목·summary·상세 링크. 기간·역할 필드는 원고에 없으므로 값이 있을 때만 표시(data-model의 선택 필드).

### 3. 인쇄 블록과 편집기

- `data-print-block` 규칙: 프로필 `profile`, 소개 `summary`, 경력 `exp-<experience.id>`, 대표 프로젝트 `proj-<project.id>`, 섹션 `section-skills|activities|education|certifications`. 홈 템플릿이 생성하며 인덱스를 쓰지 않는다.
- `.print-lead`: 경력·프로젝트 블록의 제목 줄 + 첫 기여/요약 한 줄을 감싼다.
- `print-layout.js`(순수): `clampSpace(mm)`, `step(mm, ±1)`, `parseStored(json) → {ok, layout, droppedIds}`, `serialize(layout, now)`, `applyFirstBlockRule(order, layout)`, `storageKey(baseurl)`. DOM·`localStorage`에 직접 접근하지 않는다.
- `print-editor.js`(DOM): 버튼 표시(JS 동작 시에만 `hidden` 해제), 복사본 생성(`cloneNode(true)` 후 모든 `[id]` 제거 또는 `pe-` 접두), 블록 목록 구성, 값 적용(`style.marginTop = mm + 'mm'`, `data-break="page"` 클래스), 상태 표시, `localStorage` 접근을 `try/catch`로 감싼 저장 어댑터, `window.print()` 호출 전 `body.print-editing` 클래스 지정과 `afterprint`에서 유지, 닫기 시 포커스 복귀, Esc 처리.
- 탭 내 편집 중 상태는 모듈 변수로 유지(닫기→열기 시 재사용), 새로고침 시 저장본에서 복원.
- `print.css`: 기본 `@page { size: A4 portrait; margin: 14mm }`. `body.print-editing`일 때는 공개 `main#resume`을 숨기고 편집 복사본만 출력. 편집 UI·나눔 표시 `display:none`.

### 4. 기본 PDF 파이프라인

1. `bundle exec jekyll build --source docs --destination _site --baseurl "<base_path>"`.
2. `node scripts/serve-site.mjs --root _site --prefix /blueseo-resume/ --port 4173 &`.
3. `node scripts/build-pdf.mjs --url http://127.0.0.1:4173/blueseo-resume/ --public https://seoyoung-like.github.io/blueseo-resume/ --out _site/resume.pdf`: 새 브라우저 컨텍스트(저장소 비어 있음) → `document.fonts.ready` 대기 → `a[href]`의 로컬 origin을 공개 URL로 치환 → `page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true })`.
4. `node scripts/verify-pdf.mjs --pdf _site/resume.pdf --html _site/index.html`: `pdfjs-dist`로 페이지 크기(595×842pt ±2), 텍스트, 링크 주석 추출 후 FR-022 검사.
5. `check-links.mjs`(PDF 생성 후 실행해 `resume.pdf` 링크도 검사), `check-content.mjs`(요약을 `$GITHUB_STEP_SUMMARY`에 기록).

### 5. 워크플로 `.github/workflows/site.yml`

- 트리거: `pull_request`(main 대상), `push`(main), `workflow_dispatch`.
- `build` job: checkout → `ruby/setup-ruby`(bundler-cache) → `actions/setup-node`(cache npm) → `npm ci` → `npx playwright install --with-deps chromium` → `actions/configure-pages`(PR에서도 base_path 계산 가능 여부는 T040에서 확인. 불가하면 PR은 `/blueseo-resume` 고정값 사용) → 단위 테스트 → Jekyll 빌드 → PDF 생성·검증 → 링크·콘텐츠 검사 → E2E → (PR) `actions/upload-artifact`로 `_site`, `resume.pdf`, `captures/` 업로드 → (push) `actions/upload-pages-artifact`로 `_site` 업로드.
- `deploy` job: `needs: build`, `if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'`, `permissions: pages: write, id-token: write`, `environment: github-pages`, `actions/deploy-pages`.
- 최상위 `permissions: contents: read`, `concurrency: { group: pages, cancel-in-progress: false }`(배포 순서 보존). PR 실행은 `group: pr-${{ github.ref }}`로 분리.
- 실패 시: 어느 단계 실패든 build job 실패 → deploy 미실행 → 마지막 성공 배포 유지(FR-055, SC-007).

### 6. 오류·보안

- 원고는 신뢰된 작성자 입력이지만 Liquid 출력은 `escape` 적용(Markdown 본문 제외). 외부 링크는 `rel="noopener"`.
- 워크플로에 비밀 값 없음. 서드파티 액션은 GitHub 공식(`actions/*`)과 `ruby/setup-ruby`만 사용하고 버전 태그를 고정한다(커밋 SHA 고정은 제안 D-09).
- `localStorage`에는 배치 숫자·불리언만 저장한다(개인정보 없음).

## 테스트 전략

| 층 | 도구 | 대상 | 실행 |
|---|---|---|---|
| 단위 | `node --test tests/unit` | print-layout 순수 함수, check-content/links 판정 함수, URL 재작성 | 로컬·CI(Ruby 불필요) |
| 빌드 산출물 | `check-links.mjs`, `check-content.mjs`, `verify-pdf.mjs` | `_site`, `resume.pdf` | CI(로컬은 O-03 해소 후) |
| E2E | `@playwright/test` | 메뉴·직접 진입·반응형·`(더미)`·편집기·저장 복원·저장소 차단(`addInitScript`로 `localStorage` 예외 주입)·JS 비활성 | CI·로컬(빌드 산출물 필요) |
| 수동 | quickstart.md 점검표 | Windows Chrome·Edge 실제 PDF, 인쇄 취소, 한글 복사, 링크, 빈 장, Safari·Firefox·모바일 열람 | 개발QA·배포QA |

원고 fixture(실제 링크 값, 섹션 생략, 긴 이력서, 빈 대표 ID, 순서 변경) 빌드는 덮어쓰기 설정 `--config docs/_config.yml,tests/fixtures/<name>/_config.yml`에서 `data_dir`(또는 프로젝트 원고 fixture는 별도 소스 복사본)로 바꿔 `_site-<name>/`에 만든다. 정확한 방식은 T010 Red 작성 시 확정하고 이 절을 갱신한다.

Red 기준: 각 테스트는 구현 전 대상 모듈/요소 부재 또는 기대 값 불일치로 실패해야 하며, 설치·문법 오류는 Red로 세지 않는다.

## 부속 문서 판단

README.md의 applicability 표가 정본이다. data-model.md·quickstart.md·design-brief.md 작성, contracts/·research.md·traceability.md 생략(이유는 README).

## Complexity Tracking

| 항목 | 필요 이유 | 더 단순한 대안을 택하지 않은 이유 |
|---|---|---|
| Node 검사 스크립트 3종 | 링크·ID·더미 보고를 PR 실패/요약으로 분리 | html-proofer(Ruby)는 로컬 Ruby 부재로 TDD 루프가 CI 의존이 됨 |
| print-layout.js 분리 | 저장본 검증·범위 계산을 브라우저 없이 Red/Green | 단일 파일이면 E2E만으로 경계값 검증, 피드백 느림 |
