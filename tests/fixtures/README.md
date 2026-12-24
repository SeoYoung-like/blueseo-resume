# 테스트 fixture

## `sites/<이름>/` — E2E 원고 fixture(T010)

`scripts/build-sites.sh`가 `docs/` 사본에 fixture 파일을 덮어 써 `_site-<이름>/`으로 빌드하고, 실제로 쓴 원고(`_data`·`about.md`·`projects/`)를 `_fixture-docs/<이름>/`에 남긴다. 기본 사이트 `_site/`의 원고는 `_fixture-docs/default/`에 있다. E2E는 지금의 `docs/`가 아니라 이 사본에서 기대값을 읽는다. 원고나 템플릿을 고쳤으면 다시 빌드한 뒤 시험한다.

공개 프로젝트(`docs/projects/*.md`)를 바꾸거나 지워도 시험이 거짓 실패하지 않게, fixture마다 쓸 프로젝트를 정해 둔다.

- `seed-projects.txt`에 이름이 있으면 공개 프로젝트 대신 고정 프로젝트(`editor-layout/projects/`)를 쓴다. 대표 ID `sample-*`를 쓰는 fixture는 여기에 올린다.
- `.fixture-remove`가 있으면 공개 프로젝트를 비우고 자체 `projects/`만 쓴다.
- 둘 다 아니면 공개 원고를 그대로 쓴다(자체 프로젝트가 있는 `fx-*`, 전체 원고를 시험하는 `leak-*`·`print-margin`).

| 이름 | 덮어쓰는 파일 | 원본과의 차이 | 확인 시험 |
|---|---|---|---|
| `editor-layout` | `.fixture-remove`, `_data/resume.yml`, `projects/*.md` | 인쇄 시험에 쓰는 고정 이력서·대표 프로젝트 두 개(r5: 편집기는 제품에서 빠졌고 이 fixture는 그대로 쓴다. `build-sites.sh`가 이 프로젝트 원고를 다른 fixture에 복사한다) | 기본 인쇄, PDF 배치, 구역 링크, 프로젝트 상세 |
| `resume-real` | `_data/resume.yml` | 연락처 4개를 실제 형식 값(fixture 전용 예시 도메인)으로 교체 | home (c) |
| `no-activities` | `_data/resume.yml` | `activities` 키 삭제 | home (d) |
| `sample-no-prefix` | `_data/resume.yml`, `projects/fx-sample-no-prefix.md` | 대표 ID를 접두사 없는 `sample: true` 프로젝트로 교체 | home (f) |
| `sample-with-prefix` | `_data/resume.yml`, `projects/fx-sample-with-prefix.md` | 대표 ID를 제목에 이미 `(더미) `가 있는 `sample: true` 프로젝트로 교체 | home (f) |
| `real-project` | `_data/resume.yml`, `projects/fx-real-project.md` | 대표 ID를 `sample` 키가 없는 프로젝트로 교체 | home (f) |
| `home-edge` | `_data/resume.yml` | 연락처 4개를 빈 값·공백만으로, 첫 경력의 `period`·`contributions` 삭제, `results` 두 항목. 둘째 경력 `blank-values`와 기술·활동에 빈 값(빈 문자열·공백·null)을 섞고 학력은 빈 값뿐 | home F-002·F-003·빈 값, responsive F-001, resume-tools 구역 링크 |
| `projects-empty` | `_data/resume.yml` | `featured_project_ids: []` | projects 빈 상태 |
| `project-full` | `_data/resume.yml`, `projects/fx-full-project.md`, `assets/fixtures/project-thumbnail.png` | 대표 ID를 [fx-full-project, sample-policy-rag]로. 선택 필드(기간·역할·팀·외부 링크·썸네일 대체 글자·설명)와 긴 링크·표(Markdown·속성 있는 HTML)·코드 블록과 표 태그 리터럴을 가진 fixture 프로젝트. 썸네일은 D2 시안 `design/d2/preview/blueseo-resume/assets/project-thumbnail.png` 사본(fixture 전용) | projects, responsive(T051) |
| `project-edge` | `_data/resume.yml`, `projects/fx-space-id.md`, `projects/fx-blank-thumb.md`, `projects/fx-deco-thumb.md`, `projects/fx-dummy-thumb.md`, `assets/fixtures/project-thumbnail.png` | 대표 ID [fx-space-id, fx-blank-thumb, fx-deco-thumb, fx-dummy-thumb]. id 끝 공백(`"fx-space-id "`, Jekyll where 미일치), 공백뿐인 thumbnail, thumbnail_alt 없는 장식용 썸네일(역할은 공백), `(더미)` 썸네일과 빈 필드·빈 목록 항목 | projects(F-004·빈 값), home(빈 기간·역할), check-content where 동일성(F-002) |
| `print-margin` | `print-margin.html` | 새 페이지 `/print-margin/`(layout 없음): 실제 `site.css`·`print.css` + 네 모서리 고정 표식 링크(`https://example.invalid/print-margin/<모서리>`)와 전폭·전고 테두리 | print-default(T025 14mm) |
| `resume-long` | `_data/resume.yml` | experience를 제목·역할·첫 기여가 긴 15개 항목으로 교체(인쇄 묶음이 본문 대부분을 차지해 페이지 경계가 묶음에 걸림) | print-default(T025 묶음 보호), pdf-default(3장 이상) |
| `print-boundary` | `_data/resume.yml`, `projects/fx-print-boundary.md` | 소개 61문장, 경력 = 첫 경력 + 채움 8개, 대표 ID 첫째 `fx-print-boundary`(기간·역할 메타 있음). 페이지 경계는 원고 길이가 아니라 시험이 정한다(BATCH-007 Q-CI-001): print-default가 두 대상 묶음 바로 앞에 강제 쪽나눔 빈 블록을 넣고, 인쇄 폭에서 잰 위치로 높이를 맞춰 제목은 쪽 끝에 들어가고 첫 본문 첫 줄은 넘치게 한다. 문장 수·채움 개수는 경계 위치와 무관하다(글꼴 렌더링이 다른 OS에서도 같은 압박). 본문에 '경력'·'대표 프로젝트' 글자를 쓰지 않는다 | print-default(fix-005 F-003, Q-CI-001), print-editor-pdf |
| `profile-photo` | `_data/resume.yml`, `assets/fixtures/profile-photo.png` | `profile.photo: "/assets/fixtures/profile-photo.png"`, `photo_alt`에 앞뒤 공백. 이미지는 합성 무늬 PNG(300×400, 실제 사람 사진 아님) | profile-photo(T052: 경로·대체 글자·96/134.4px·640/641 경계·인쇄), resume-tools |
| `profile-photo-remote` | `_data/resume.yml` | `photo: "https://example.invalid/profile.png"`, `photo_alt`는 공백뿐 | profile-photo(https 그대로·alt="") |
| `profile-photo-dummy` | `_data/resume.yml` | `photo`·`photo_alt`가 `(더미)`로 시작 | profile-photo(요소·자리 없음) |
| `profile-photo-blank` | `_data/resume.yml` | `photo: "   "`(공백뿐) | profile-photo(요소·자리 없음) |
| `print-article` | `_data/resume.yml`, `assets/fixtures/profile-photo.png` | 사진 있음. 경력 = 한 장보다 짧은 `article-fit`(첫 기여 1 + 짧은 기여 3, 성과·기술 있음), 한 장보다 긴 `article-long`(기여 48문장에 번호), 짧은 `article-tail`. 기본 대표 프로젝트·구역은 그대로 | print-article(T025·T026: 사진·5px·14mm·article 통째 이동·긴 항목 이어짐·빈 장 없음·build-pdf 사진 로드) |
| `print-compare` | `_data/resume.yml`, `assets/fixtures/profile-photo.png` | R1-F-002: 웹 기본 인쇄와 배포 PDF의 쪽·글자 좌표·공개 링크 비교용. `resume-long`(긴 경력 15개 = 날짜 열이 있는 여러 항목·여러 쪽, 대표 프로젝트 상세 링크 2개가 뒤쪽 쪽)에 사진과 실제 형식 연락처 4개(mailto·https)를 더했다. 첫 쪽 링크 4개, 뒤쪽 링크 2개. 사용: `print-compare.spec.mjs`. |
| `project-preview` | `_data/resume.yml`, `projects/fx-pv-{all,team,thumb,none,long,blank,blank-mix,mixed,single,scalar}.md`, `assets/fixtures/project-thumbnail.png` | T053: 홈·목록의 항목 전체 진입과 포인터 옆 미리보기. 대표 ID 다섯 개가 미리보기 필드 조합이 다르다 — `fx-pv-all`(썸네일·팀·기술 스택·LLM 주제 + GitHub 링크와 `(더미)` 데모 텍스트), `fx-pv-team`(팀만), `fx-pv-thumb`(썸네일만), `fx-pv-none`(기간·역할만 = 미리보기 없음), `fx-pv-long`(기술 스택 30개·LLM 주제 12개로 패널이 화면 높이를 넘음). 뒤 다섯은 배열 값 처리(fix-002 R2-T053-F-002) — `fx-pv-blank`(빈 문자열·공백·null만 = 미리보기 없음), `fx-pv-blank-mix`(썸네일·팀 + 빈 값 배열 = 팀 행만), `fx-pv-mixed`(실제 값과 빈 원소 혼합 + `&`·`<`), `fx-pv-single`(값 하나씩, 앞뒤 공백), `fx-pv-scalar`(목록이 아닌 문자열 하나). 사용: `project-entry.spec.mjs`. |
| `print-reorder` | `_data/resume.yml` | 경력 앞에 `fx-reorder-added` 추가, 대표 ID 순서를 [sample-support-triage, sample-policy-rag]로. 기존 블록 ID는 그대로 | 사용하는 시험 없음(r5: 인쇄 편집기와 함께 시험이 빠졌다). 빌드는 `build-sites.sh`가 그대로 한다 |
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
