# 테스트 fixture

## `sites/<이름>/` — E2E 원고 fixture(T010)

`scripts/build-sites.sh`가 `docs/`를 컨테이너 임시 폴더에 복사하고, `.fixture-remove`에 `projects/*.md`가 있으면 임시 사본의 프로젝트 Markdown 파일을 제거한다. 프로젝트가 이미 없으면 그대로 이어간다. fixture 원고를 덮어 써 `_site-<이름>/`으로 빌드하고, 실제 빌드 입력(`_data`·`about.md`·`projects/`)을 `_fixture-docs/<이름>/`에 남긴다. 고정 샘플 ID를 사용하는 fixture에는 `editor-layout/projects/`의 같은 샘플 원고를 넣는다.

| 이름 | 덮어쓰는 파일 | 원본과의 차이 | 확인 시험 |
|---|---|---|---|
| `editor-layout` | `.fixture-remove`, `_data/resume.yml`, `projects/*.md` | 인쇄와 편집 시험에 쓰는 고정 이력서·대표 프로젝트 두 개 | 인쇄 편집, PDF 배치, 프로젝트 상세 |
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
| `print-boundary` | `_data/resume.yml`, `projects/fx-print-boundary.md` | 소개 61문장, 경력 = 첫 경력 + 채움 8개, 대표 ID 첫째 `fx-print-boundary`(기간·역할 메타 있음). 페이지 경계는 원고 길이가 아니라 시험이 정한다(BATCH-007 Q-CI-001): print-default가 두 대상 묶음 바로 앞에 강제 쪽나눔 빈 블록을 넣고, 인쇄 폭에서 잰 위치로 높이를 맞춰 제목은 쪽 끝에 들어가고 첫 본문 첫 줄은 넘치게 한다. 문장 수·채움 개수는 경계 위치와 무관하다(글꼴 렌더링이 다른 OS에서도 같은 압박). 본문에 '경력'·'대표 프로젝트' 글자를 쓰지 않는다 | print-default(fix-005 F-003, Q-CI-001), print-editor-pdf |
| `print-reorder` | `_data/resume.yml` | 경력 앞에 `fx-reorder-added` 추가, 대표 ID 순서를 [sample-support-triage, sample-policy-rag]로. 기존 블록 ID는 그대로 | print-editor(T032 ID 기반 복원·현재 첫 항목의 섹션 제목) |
| `capture-reorder` | `.fixture-remove`(`projects/*.md`), `_data/resume.yml`, `projects/fx-cap-alpha.md`, `projects/fx-cap-beta.md` | 공개 프로젝트 원고를 지우고 통제한 상세 2개만 둔다. 대표 ID [fx-cap-beta, fx-cap-alpha](파일 이름순 첫째와 다른 대표 첫째) | capture-mobile(B7-F-002 대표 순서·없는 ID·404 격리 사본) |
| `capture-featured-empty` | `.fixture-remove`(`projects/*.md`), `_data/resume.yml`, `projects/fx-cap-alpha.md`, `projects/fx-cap-beta.md` | 공개 프로젝트 원고를 지우고 통제한 상세 2개, 대표 ID 빈 목록 | capture-mobile(빈 대표 + 상세 있음 → 파일 이름순 첫 상세) |
| `capture-all-empty` | `.fixture-remove`(`projects/*.md`), `_data/resume.yml` | 공개 프로젝트 원고를 지우고 상세 원고 없음, 대표 ID 빈 목록(목록 페이지 `projects/index.html`은 유지) | capture-mobile(모두 없음 → 3장 + 생략 사유) |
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
