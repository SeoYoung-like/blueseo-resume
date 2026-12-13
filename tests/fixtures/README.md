# 테스트 fixture

## `sites/<이름>/` — E2E 원고 fixture(T010)

`scripts/build-sites.sh`가 `docs/`를 컨테이너 임시 폴더에 복사(기획 폴더 제외)하고, 각 폴더의 파일을 같은 상대 경로에 덮어써 `_site-<이름>/`으로 빌드한다. 공개 원고(`docs/`)는 바꾸지 않는다.

| 이름 | 덮어쓰는 파일 | 원본과의 차이 | 확인 시험 |
|---|---|---|---|
| `resume-real` | `_data/resume.yml` | 연락처 4개를 실제 형식 값(fixture 전용 예시 도메인)으로 교체 | home (c) |
| `no-activities` | `_data/resume.yml` | `activities` 키 삭제 | home (d) |
| `sample-no-prefix` | `_data/resume.yml`, `projects/fx-sample-no-prefix.md` | 대표 ID를 접두사 없는 `sample: true` 프로젝트로 교체 | home (f) |
| `sample-with-prefix` | `_data/resume.yml`, `projects/fx-sample-with-prefix.md` | 대표 ID를 제목에 이미 `(더미) `가 있는 `sample: true` 프로젝트로 교체 | home (f) |
| `real-project` | `_data/resume.yml`, `projects/fx-real-project.md` | 대표 ID를 `sample` 키가 없는 프로젝트로 교체 | home (f) |
| `home-edge` | `_data/resume.yml` | 연락처 4개를 빈 값·공백만으로, 첫 경력의 `period`·`contributions` 삭제, `results` 두 항목 | home F-002·F-003, responsive F-001 |
| `projects-empty` | `_data/resume.yml` | `featured_project_ids: []` | projects 빈 상태 |
| `project-full` | `_data/resume.yml`, `projects/fx-full-project.md`, `assets/fixtures/project-thumbnail.png` | 대표 ID를 [fx-full-project, sample-policy-rag]로. 선택 필드(기간·역할·팀·외부 링크·썸네일 대체 글자·설명)와 긴 링크·표(Markdown·속성 있는 HTML)·코드 블록과 표 태그 리터럴을 가진 fixture 프로젝트. 썸네일은 D2 시안 `design/d2/preview/blueseo-resume/assets/project-thumbnail.png` 사본(fixture 전용) | projects, responsive(T051) |
| `project-edge` | `_data/resume.yml`, `projects/fx-space-id.md`, `projects/fx-blank-thumb.md`, `projects/fx-deco-thumb.md`, `assets/fixtures/project-thumbnail.png` | 대표 ID [fx-space-id, fx-blank-thumb, fx-deco-thumb]. id 끝 공백(`"fx-space-id "`, Jekyll where 미일치), 공백뿐인 thumbnail, thumbnail_alt 없는 장식용 썸네일 | projects(F-004), check-content where 동일성(F-002) |
| `print-margin` | `print-margin.html` | 새 페이지 `/print-margin/`(layout 없음): 실제 `site.css`·`print.css` + 네 모서리 고정 표식 링크(`https://example.invalid/print-margin/<모서리>`)와 전폭·전고 테두리 | print-default(T025 14mm) |
| `resume-long` | `_data/resume.yml` | experience를 제목·역할·첫 기여가 긴 15개 항목으로 교체(인쇄 묶음이 본문 대부분을 차지해 페이지 경계가 묶음에 걸림) | print-default(T025 묶음 보호), pdf-default(3장 이상) |
| `print-boundary` | `_data/resume.yml`, `projects/fx-print-boundary.md` | 소개 61문장, 경력 = 첫 경력 + 채움 8개, 대표 ID 첫째 `fx-print-boundary`(기간·역할 메타 있음). 보호 규칙을 끄면 첫 경력·첫 대표 프로젝트 묶음이 각각 1→2쪽, 2→3쪽 경계에서 갈라진다(Chromium 160, BATCH-006 T036 D2 인쇄 값 기준. fix-005의 36문장·13개에서 재조정. 인쇄 세부 값이 바뀌면 시험의 '보호 없음' 단언이 재조정 필요를 알린다). 본문에 '경력'·'대표 프로젝트' 글자를 쓰지 않는다 | print-default(fix-005 F-003) |
| `print-reorder` | `_data/resume.yml` | 경력 앞에 `fx-reorder-added` 추가, 대표 ID 순서를 [sample-support-triage, sample-policy-rag]로. 기존 블록 ID는 그대로 | print-editor(T032 ID 기반 복원·현재 첫 항목의 섹션 제목) |
| `contact-change` | `_data/resume.yml` | `profile.summary` 한 문장과 `contact.github_url`(fixture 실제 형식 링크) 변경 | pdf-default(T029 US4 AS2) |
| `leak-open` | `_config.yml`, `001-github-pages-resume/leak-test.md`, `resume.pdf` | `exclude: []`로 기획 폴더 제외 해제. 기획 문서(front matter `permalink: /leak-test/`, 본문 기획 표식)와 자리표시 `resume.pdf`(T029 전 다운로드 링크 대상) | check-links T024(실패) |
| `leak-closed` | `001-github-pages-resume/leak-test.md`, `resume.pdf` | 원래 `docs/_config.yml` exclude 유지. 같은 기획 문서와 자리표시 PDF | check-links T024(통과) |

각 `_data/resume.yml`은 BATCH-002 fix002 후보(`home-edge`는 BATCH-003 impl 후보)의 `docs/_data/resume.yml` 사본이며, 첫 줄 주석에 원본과의 차이를 적었다. 원고 구조가 바뀌면 이 사본도 함께 갱신한다.

## `content/<사례>/` — 원고 검사 fixture(T020)

`docs/` 형태의 원고 폴더(`_data/resume.yml`, `about.md`, `projects/*.md`). `ok`(정상), `missing-id`(대표 ID `ghost` 없음), `duplicate-id`(대표 ID `alpha` 중복, 프로젝트 id `beta` 중복), `planning-copy`(`ok` + 기획 폴더 `001-example-plan/` 안의 `(더미)` 문자열, 보고 대상 아님). 프로젝트 id 없음·빈 대표 목록·파싱 오류는 시험이 임시 사본을 고쳐 만든다.

## `links/<사례>/` — 링크 검사 fixture(T022)

빌드된 사이트 루트(`/blueseo-resume/`에 대응)를 손으로 만든 최소 HTML. `ok`(상대·접두사·공개 절대 URL·디렉터리·퍼센트 인코딩·srcset·id/name 조각, 외부·다른 저장소 무시)와 사례별 한 곳만 바꾼 `broken-link`, `unprefixed-asset`, `missing-fragment-same-page`, `missing-fragment-other-page`, `public-absolute-missing`, `planning-leak-dir`. `srcset-comma`: URL 안에 쉼표가 있는 srcset 후보(외부 CDN·`data:`·끝 쉼표) 뒤의 내부 후보 두 개만 missing.

## `pdf/` — 기본 PDF 검증 fixture(T027)

`<이름>.html`(홈 축약본: `main#resume`, 화면 전용 메뉴·다운로드·버튼 포함)과 손으로 쓴 PDF 추출 모델 `<이름>[.append].pdf.json`(쪽별 크기·텍스트·링크). `home`(none·append), `contact-changed`(GitHub 링크만 변경), `url-in-body`(본문에 링크와 같은 URL 문자열). 누락·한글·링크·localhost·접두사·Letter 사례는 시험이 모델 사본을 고쳐 만든다. 실제 Chromium PDF 검증은 `tests/e2e/pdf-default.spec.mjs`.
