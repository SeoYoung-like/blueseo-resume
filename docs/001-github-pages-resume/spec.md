<!-- planning-doc-marker: blueseo-resume-planning -->
# Feature Specification: GitHub Pages 이력서·포트폴리오 첫 버전

**Feature Branch**: `001-github-pages-resume` (기획 폴더 이름. 브랜치는 만들지 않았다)
**Created**: 2026-12-10
**Revision**: r4 (r1 리뷰 R1-01~17, r2·r3 수정 영향 리뷰 반영)
**Status**: Ready for design (r4, 사용자 별도 승인 없음 — 상위 지시의 확정 범위 기준)
**Input**: 전체총괄 지시 `C2674-20261210-01-planning-1`, 실행 `R-20261210-01`의 intake.md 사용자 원문 — "planning 폴더 내용과 현재 세션 논의 내용 확인해서 진행. GitHub Pages에 최종 배포할 것." 구현·검수 기준은 `planning/04~07`(작업 트리 기준, 미커밋 갱신 포함), 원고 양식은 `planning/03`, 배경은 `planning/01~02`, 원고는 `content-drafts/`.

## 범위 요약

GitHub Pages(`https://seoyoung-like.github.io/blueseo-resume/`, 원격 `SeoYoung-like/blueseo-resume`)에 다음을 공개한다.

- 포함: 반응형 홈(이력서), 프로젝트 목록·상세, 자기소개서, `(더미)` 표시 규칙, 같은 원고로 빌드하는 기본 A4 PDF(`resume.pdf`), 인쇄 편집기와 `localStorage` 임시저장·복원, README 원고 편집 경로, PR 검사(웹 빌드·기본 PDF·모바일 캡처 산출물, 내부 링크·대표 프로젝트 ID 실패 검사, `(더미)` 위치 요약), GitHub Actions를 통한 Pages 배포.
- 제외(후속 후보, `planning/06` §3): 한 단계 되돌리기, 항목 바로 찾기, 이름 붙인 여러 배치·내보내기, 페이지 단위 A4 미리보기, 브라우저 원고 편집 폼, 로그인형 관리 화면(Decap CMS 등), 프로필 사진(논의 중 제안, 최신 04~07에 없음).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 채용 담당자가 이력서 홈을 읽는다 (Priority: P1)

방문자가 사이트 기본 주소를 열면 이력서가 바로 보이고 이름·직무·연락처·소개·경력·대표 프로젝트·기술·활동·학력·자격을 읽는다. 모바일 360px에서도 가로 스크롤 없이 읽는다.

**Why this priority**: 사이트의 첫 목적이며 PDF·인쇄 편집의 원본 DOM(`main#resume`)이다.

**Independent Test**: `docs/_data/resume.yml`로 빌드한 홈을 360·768·1280px에서 열어 읽는 순서, 날짜 열 위치, `(더미)` 표시, 링크 여부를 확인한다.

**Acceptance Scenarios**:

1. **Given** 빌드된 사이트, **When** `/blueseo-resume/`를 연다, **Then** 공통 메뉴 → 이름·직무·연락처 → 두 PDF 버튼 → 소개 → 경력·대표 프로젝트 → 기술·활동·학력·자격 순으로 표시된다.
2. **Given** 경력 항목, **When** 폭이 640px 초과이면 날짜가 약 7rem 왼쪽 열에, 640px 이하이면 항목 위에 표시된다.
3. **Given** 값이 `(더미)`로 시작하는 연락처, **When** 홈을 렌더링한다, **Then** `<a>`가 아닌 일반 텍스트로 표시되고, `(더미)`로 시작하지 않는 연락처는 링크(`mailto:` 포함)로 표시된다.
4. **Given** 원고에서 생략한 선택 항목(예: `activities` 키 없음), **When** 렌더링, **Then** 해당 섹션 제목도 표시되지 않는다.

---

### User Story 2 - 방문자가 프로젝트 목록과 상세를 탐색한다 (Priority: P1)

방문자가 프로젝트 메뉴에서 대표작 1~2개를 고르고 상세에서 문제·역할·기술 선택·결과와 근거를 읽는다. 상세 주소를 직접 입력해도 열리고 프로젝트 메뉴가 활성이다.

**Independent Test**: `/blueseo-resume/projects/`, `/blueseo-resume/projects/sample-policy-rag/`를 직접 열고 메뉴 활성·링크·이미지·긴 링크 넘침을 확인한다.

**Acceptance Scenarios**:

1. **Given** `featured_project_ids`의 두 ID, **When** 목록을 연다, **Then** 두 카드가 원고 순서로 보이고 카드마다 프로젝트명·기간/역할(입력된 경우)·요약·상세 링크가 있다.
2. **Given** `sample: true` 프로젝트, **When** 목록·상세·홈·기본 PDF·편집 PDF에 제목이 나온다, **Then** 제목은 `(더미) `로 정확히 한 번 시작한다(`(더미) (더미)` 없음).
3. **Given** 상세 페이지, **When** 직접 진입, **Then** 상단 메뉴 중 프로젝트가 활성 표시(`aria-current="page"` 또는 동등 표시)된다.
4. **Given** 상세의 외부 링크·코드 블록·표, **When** 360px, **Then** 페이지 전체 가로 스크롤이 생기지 않는다(표·코드 블록은 자체 스크롤 허용).

---

### User Story 3 - 방문자가 자기소개서를 읽는다 (Priority: P2)

공통 메뉴에서 `/about/`을 열고 계기·문제 해결·협업·방향 문단을 한 열(최대 40rem)로 읽는다. 예시 문단은 `(더미)`로 시작한다.

**Acceptance Scenarios**:

1. **Given** `docs/about.md`, **When** `/blueseo-resume/about/`를 직접 연다, **Then** 자기소개서 메뉴가 활성이고 네 절이 순서대로 보인다.
2. **Given** 원고의 예시 문단, **When** 렌더링, **Then** 문단 텍스트가 `(더미)`로 시작한다(원고 그대로).

---

### User Story 4 - 방문자가 기본 PDF를 내려받는다 (Priority: P1)

방문자가 **기본 PDF 다운로드**로 같은 배포의 웹 이력서와 같은 원고·기본 인쇄 배치로 만든 A4 `resume.pdf`를 받는다.

**Independent Test**: CI가 만든 `resume.pdf`의 텍스트를 추출해 홈 `main#resume`의 텍스트와 비교하고, 링크 대상이 공개 주소인지 확인한다.

**Acceptance Scenarios**:

1. **Given** 같은 커밋의 빌드, **When** PDF를 생성, **Then** A4 세로·사방 14mm, 메뉴·버튼·편집 도구가 없고, 한글 텍스트를 선택·복사(추출)할 수 있다.
2. **Given** 이력서 YAML의 문장 한 줄 변경, **When** 같은 워크플로가 실행, **Then** 웹 홈과 PDF 모두 새 문장을 포함한다.
3. **Given** PDF의 링크, **When** 링크 주석을 추출, **Then** 사이트 내부 링크는 `https://seoyoung-like.github.io/blueseo-resume/...` 형태이고 `localhost`·`127.0.0.1`을 포함하지 않는다.
4. **Given** PDF 생성 또는 검증 실패, **When** `main` 워크플로, **Then** 배포 job이 실행되지 않아 마지막 성공 배포가 유지된다.
5. **Given** 브라우저에 저장한 개인 배치, **When** 기본 PDF를 생성하거나 홈을 기본 인쇄, **Then** 개인 배치가 적용되지 않는다.

---

### User Story 5 - 작성자가 인쇄 편집기로 개인 배치를 만들고 저장한다 (Priority: P1)

작성자가 홈의 **PDF로 저장**을 눌러 현재 이력서 복사본과 인쇄 도구를 열고, 항목 앞 여백(0~24mm, 2mm 단위)과 **새 페이지에서 시작**을 조정해 **임시저장** 후 **인쇄 / PDF 저장**한다. 재방문 시 같은 배치가 복원된다.

**Independent Test**: Playwright로 편집기를 열어 블록 하나에 8mm, 다른 블록에 새 페이지를 지정·저장하고 새로고침 후 복원을 확인한다. 실제 PDF는 Windows Chrome·Edge에서 수동 저장해 확인한다.

**Acceptance Scenarios**:

1. **Given** 홈, **When** **PDF로 저장**을 누른다, **Then** 편집 영역이 A4 인쇄 영역 폭으로 열리고, 복사본 안에 원본과 같은 `id` 속성이 중복되지 않으며, 포커스가 편집 영역 제목으로 이동한다.
2. **Given** 선택한 블록의 추가 여백 0mm(기본 배치와 같은 위치), **When** **앞 여백 +**를 13번 누른다, **Then** 값은 24mm에서 멈추고 **−**를 누르면 2mm씩 줄어 0mm에서 멈춘다. 화면 배치와 현재 값 표시가 즉시 갱신되며, 8mm일 때 그 블록의 첫 본문(제목 줄)이 같은 폭에서 모든 값이 0인 편집 복사본(기준본)보다 8mm 아래다.
3. **Given** 첫 출력 블록, **When** **새 페이지에서 시작**을 켠다, **Then** 맨 앞 빈 장이 생기지 않는다(첫 블록에는 강제 나눔을 적용하지 않고 UI가 그 사실을 표시한다).
4. **Given** 변경 후 **임시저장**, **When** 페이지를 새로고침하고 다시 편집기를 연다, **Then** 블록별 값이 복원되고 상태가 **저장됨 · <시각>**이다.
5. **Given** 저장 후 추가 변경, **When** 상태를 본다, **Then** **저장되지 않은 변경**이 표시된다. 같은 탭에서 닫았다 다시 열면 탭의 편집 중 값이 유지된다.
6. **Given** 저장본의 블록 ID가 최신 원고에 없거나 원고 순서가 바뀜, **When** 복원, **Then** 없는 ID는 건너뛰고 남은 ID는 위치와 무관하게 복원되며 새 블록은 기본값(0mm, 나눔 없음)이다.
7. **Given** **기본 배치로 초기화**, **When** 누른다, **Then** 적용 값과 저장본이 지워지고 다시 열어도 기본 배치다.
8. **Given** **편집 닫기**(또는 Esc), **When** 누른다, **Then** 공개 이력서로 복귀하고 포커스가 **PDF로 저장** 버튼으로 돌아온다.
9. **Given** **인쇄 / PDF 저장**, **When** 인쇄 창을 취소, **Then** 편집 화면과 편집 중 값이 그대로 남는다.

---

### User Story 6 - 저장소 제한·손상에도 편집과 인쇄를 계속한다 (Priority: P2)

**Acceptance Scenarios**:

1. **Given** `localStorage` 접근이 예외를 던짐(차단), **When** 편집기를 열고 **임시저장**, **Then** 기본 배치로 열리고 저장 실패 상태가 표시되며 여백 조절과 인쇄는 계속 동작한다.
2. **Given** 저장 키의 값이 JSON이 아니거나 `version`이 1이 아니거나 `blocks`가 객체가 아님, **When** 편집기 열기, **Then** 오류 없이 기본 배치로 연다.
3. **Given** 특정 블록 값만 잘못됨(범위 밖·홀수·숫자 아님·`startNewPage` 비불리언), **When** 복원, **Then** 그 블록만 기본값으로 두고 나머지는 복원한다.
4. **Given** JavaScript 비활성, **When** 세 페이지를 연다, **Then** 메뉴와 본문이 보이고 **기본 PDF 다운로드**는 동작하며 **PDF로 저장** 버튼은 표시되지 않는다.

---

### User Story 7 - 작성자가 README 경로로 원고를 고치고 PR에서 검토한다 (Priority: P1)

작성자가 README의 **이력서 수정 / 자기소개서 수정 / 프로젝트 추가** 경로를 찾아 편집 브랜치에서 커밋하고(여러 파일은 `github.dev`), PR에서 검사 결과와 산출물을 확인한 뒤 `main`에 반영한다.

**Independent Test**: 원고 한 줄 변경 PR, 깨진 내부 링크 PR, 없는 대표 ID PR을 각각 만들어 Actions 결과를 본다(T 작업의 fixture 테스트로 먼저 검증).

**Acceptance Scenarios**:

1. **Given** README, **When** 작성자가 읽는다, **Then** 세 경로(`docs/_data/resume.yml`, `docs/about.md`, `docs/projects/`), 편집 브랜치·PR 흐름, `github.dev`(`.` 키) 안내, `sample: true`·`(더미)` 규칙, 대표 프로젝트 ID 변경 방법이 있다.
2. **Given** PR, **When** 검사 워크플로가 끝난다, **Then** 산출물에 웹 빌드(`_site`), `resume.pdf`, 360px 모바일 캡처가 있다. 캡처는 상세 원고가 있으면 홈·프로젝트 목록·상세 1편·자기소개서 4장, 상세 원고와 대표 ID가 모두 없으면 3장과 상세 생략 사유이며, 대표 ID만 있고 상세가 없으면 검사 실패다.
3. **Given** `_site` 안의 사이트 내부 링크·자산이 존재하지 않는 경로를 가리킴, **When** 검사, **Then** 실패하고 요약에 원본 페이지와 깨진 대상을 표시한다.
4. **Given** `featured_project_ids`에 상세 원고가 없는 ID, **When** 검사, **Then** 실패하고 해당 ID를 표시한다.
5. **Given** 원고에 남은 `(더미)` 항목, **When** 검사, **Then** 실패하지 않고 Actions 요약에 파일·줄(또는 YAML 경로)·문구 목록이 나온다.
6. **Given** `main`에 반영, **When** 워크플로 성공, **Then** HTML과 PDF가 같은 Pages 아티팩트로 배포된다. PR 실행은 배포하지 않는다.

### Edge Cases

- 제목이 첫 페이지 하단에 닿는 긴 이력서: 제목과 첫 짧은 문단(또는 첫 성과 불릿)이 `.print-lead`로 함께 다음 장으로 넘어가고 긴 본문은 여러 장으로 이어진다.
- 프로젝트가 0개 또는 `featured_project_ids` 비어 있음: 홈의 대표 프로젝트 섹션과 목록의 카드가 숨겨지고 목록 페이지에는 빈 상태 문구가 표시된다(검사 실패 아님).
- 같은 블록에 여백과 새 페이지를 함께 지정: 두 설정은 독립적으로 저장·적용된다.
- `/blueseo-resume/`와 `/blueseo-resume/index.html`: 같은 저장 키를 사용한다.
- 사용자 사이트 저장소(`<user>.github.io`)로 옮길 때: `baseurl`만 바꾸면 링크·자산·저장 키가 맞춰진다(첫 버전 배포 대상은 프로젝트 저장소).
- 시크릿 모드·브라우저/도메인 변경·데이터 삭제: 저장본이 없을 수 있으며 기본 배치로 연다.
- 상세 원고 본문 첫 줄의 H1이 제목과 중복: 레이아웃이 제목을 한 번만 렌더링한다(이관 시 본문 H1 제거).

## Requirements *(mandatory)*

### Functional Requirements

**페이지·메뉴·콘텐츠**

- **FR-001**: 홈 `/`, 프로젝트 `/projects/`, 프로젝트 상세 `/projects/<slug>/`, 자기소개서 `/about/`를 각각 정적 HTML로 제공하고 `/blueseo-resume/` 접두사 아래에서 직접 진입·새로고침이 가능해야 한다.
- **FR-002**: 모든 페이지의 공통 메뉴는 **홈(이력서) → 프로젝트 → 자기소개서** 순서이며 현재 페이지(상세는 프로젝트)를 시각적·`aria-current`로 표시한다.
- **FR-003**: 모든 내부 페이지·CSS·글꼴·이미지·PDF 링크는 Pages `baseurl`을 반영해야 한다(하드코딩된 `/assets/...` 금지).
- **FR-004**: 홈은 `docs/_data/resume.yml`로 이름·직무·소개·연락처·경력·기술·활동·학력·자격과 대표 프로젝트의 ID·순서를 렌더링한다. 대표 프로젝트의 제목·요약 원본은 프로젝트 Markdown이다. 키가 없거나 빈 선택 섹션은 숨기고, 키가 없거나 빈 선택 섹션은 숨긴다. 세부 직무(프런트엔드·백엔드)를 고정 표시하지 않는다.
- **FR-005**: 대표 프로젝트는 `featured_project_ids` 순서로 홈과 목록에 표시하고 각 항목은 상세로 연결한다.
- **FR-006**: 프로젝트 상세는 프로젝트별 Markdown(`docs/projects/<slug>.md`)의 front matter(`id`, `title`, `permalink`, `sample`, `stack`, `summary` 등)와 본문으로 빌드한다.
- **FR-007**: 자기소개서는 `docs/about.md`에서 빌드하고 본문 폭 최대 40rem의 한 열로 표시한다.

**`(더미)` 표시**

- **FR-010**: `sample: true` 프로젝트 제목은 목록·상세·홈·기본 PDF·편집 PDF에서 `(더미) `로 정확히 한 번 시작한다. 원고 제목에 이미 접두사가 있으면 추가하지 않는다.
- **FR-011**: 이력서·자기소개서의 예시 값과 문단은 원고 텍스트 그대로 `(더미)`로 시작해 화면·PDF에서 선택·복사 가능한 텍스트로 표시한다.
- **FR-012**: `(더미)`로 시작하는 연락처와 외부 링크 값은 링크가 아닌 일반 텍스트로, 그 밖의 값은 링크로 표시한다(이메일은 `mailto:`).

**기본 PDF**

- **FR-020**: 배포 워크플로는 같은 커밋의 빌드 결과를 Pages와 같은 경로 접두사로 로컬 HTTP에서 열고, Playwright Chromium으로 홈을 글꼴 로드 후 기본 인쇄 CSS(`preferCSSPageSize`)로 출력해 `resume.pdf`를 생성한다. 브라우저 저장소 값을 읽지 않는다.
- **FR-021**: PDF 안의 사이트 내부 링크는 공개 주소(`site.url + baseurl`)로 기록한다.
- **FR-022**: PDF 검증은 (a) 파일 존재·모든 페이지 A4 크기, (b) 한글 텍스트 추출 가능, (c) **인쇄 대상 범위** — 홈 `main#resume`에서 화면 전용 요소(`[data-screen-only]`: 두 PDF 버튼·다운로드 링크·편집기)를 제외한 부분 — 의 본문 텍스트를 공백·줄바꿈 정규화한 결과가 PDF 텍스트(같은 정규화)와 일치, (d) 같은 인쇄 대상 범위의 모든 링크(프로젝트 상세·실제 연락처)에서 산출한 기대 대상 집합과 PDF 링크 주석 집합이 같음 — 누락·여분·로컬 주소(`localhost`/`127.0.0.1`)·잘못된 접두사는 실패 — 을 확인하고 하나라도 실패하면 job을 실패시킨다.
- **FR-023**: 홈의 **기본 PDF 다운로드**는 같은 배포의 `resume.pdf`로 연결한다.

**인쇄·인쇄 편집**

- **FR-030**: `print.css`는 A4 세로·사방 14mm 기본 배치를 정의하고 메뉴·화면 버튼·편집 도구·나눔 표시를 숨기며, 제목+첫 짧은 문단 또는 첫 성과 불릿을 `.print-lead`(`break-inside: avoid`)로 묶는다.
- **FR-031**: 경력, 대표 프로젝트, 섹션(소개·기술·활동·학력·자격) 등 조절 단위마다 원고 ID 기반의 고유 `data-print-block`을 부여하며 원고 순서가 바뀌어도 값이 같다.
- **FR-032**: **PDF로 저장**은 현재 로드된 `main#resume`의 복사본을 편집 영역에 A4 인쇄 영역 폭으로 표시하고, 복사본의 `id` 속성 중복을 제거하며, 복사본의 사이트 내부 링크를 공개 주소(`site.url + baseurl`) 기준 절대 URL로 바꿔 로컬·미리보기에서 저장한 편집 PDF도 공개 주소로 연결되게 한다.
- **FR-033**: 편집기는 블록 선택 목록(이름, 현재 여백, 새 페이지 여부), **앞 여백 + / −**(기본 간격에 더하는 추가 여백 0~24mm, 2mm 단위, 끝에서 정지. 0mm는 기본 배치와 같은 위치), **새 페이지에서 시작** 토글, **임시저장**, **기본 배치로 초기화**, **인쇄 / PDF 저장**, **편집 닫기**를 제공하고 모두 키보드로 조작 가능해야 한다.
- **FR-034**: **새 페이지에서 시작**은 해당 블록에 `break-before: page`를 적용하되 첫 출력 블록에는 적용하지 않는다. 화면에는 수동 나눔 위치를 화면 전용 표시로 보여준다.
- **FR-035**: **인쇄 / PDF 저장**은 편집 상태를 적용한 복사본만 출력 대상으로 지정한 뒤 `window.print()`를 호출하고, 인쇄 종료·취소 후 편집 상태를 유지한다.
- **FR-036**: **편집 닫기**는 편집 영역을 숨기고 공개 이력서 배치로 복귀하며 포커스를 **PDF로 저장** 버튼에 돌려준다. 같은 탭에서 다시 열면 탭의 편집 중 값을 이어서 표시한다.

**임시저장**

- **FR-040**: 저장 키는 `resume-print-layout:v1:` + 사이트 루트 경로(`baseurl` + `/`)이며 값은 `{ "version": 1, "savedAt": <ISO 8601>, "blocks": { "<blockId>": { "spaceBeforeMm": <0~24 짝수>, "startNewPage": <boolean> } } }`이다.
- **FR-041**: 열기 시 유효한 저장본을 최신 복사본에 ID로 적용하고, 없는 ID는 건너뛰며 새 블록은 기본값을 쓴다. 전체 형식이 손상되면 기본 배치, 블록 단위 오류는 그 블록만 기본값이다. `savedAt`이 없거나 유효한 ISO 8601이 아니면 유효 블록은 복원하고 상태는 시각 없이 **저장됨**으로 표시한다.
- **FR-042**: 상태 표시는 **저장되지 않은 변경**, **저장됨 · <시각>**, 저장 실패(저장소 사용 불가) 세 가지를 구분하며 `aria-live="polite"`로 알린다.
- **FR-043**: **기본 배치로 초기화**는 적용 값과 저장본을 지운다. 저장소 접근 실패 시 적용 값만 초기화하고 실패 상태를 표시한다.
- **FR-044**: 저장소 차단·손상·저장 실패에도 편집과 인쇄는 계속 가능해야 한다.

**원고 관리·검사·배포**

- **FR-050**: 저장소 README에 **이력서 수정**(`docs/_data/resume.yml`), **자기소개서 수정**(`docs/about.md`), **프로젝트 추가**(`docs/projects/`) 경로, 편집 브랜치·PR 흐름, `github.dev` 안내, `sample: true`·`(더미)`·대표 ID 규칙을 제공한다.
- **FR-051**: PR 워크플로는 Jekyll 웹 빌드, 기본 PDF, 360px 모바일 캡처를 검토용 Actions 산출물로 올린다.
- **FR-052**: 빌드 결과의 사이트 내부 링크(`href`, `src`, `srcset`) — 상대 경로, `baseurl` 접두 경로, 공개 사이트 절대 URL(`https://seoyoung-like.github.io/blueseo-resume/...`) — 가 존재하지 않는 파일이나 대상 페이지에 없는 조각 식별자(`#id`)를 가리키면 검사를 실패시킨다. 같은 사이트 다른 저장소 경로와 외부 링크는 첫 버전 실패 대상이 아니다.
- **FR-053**: `featured_project_ids`의 각 ID에 대응하는 상세 원고(`id` front matter)가 없거나 ID가 중복되면 검사를 실패시킨다.
- **FR-054**: 원고 파일(`docs/_data/resume.yml`, `docs/about.md`, `docs/projects/*.md`)에 `(더미)`가 남은 위치(파일, 줄 또는 YAML 경로, 문구)를 Actions 요약에 표시하되 실패로 처리하지 않는다. 기획 폴더는 보고 대상이 아니다.
- **FR-055**: `main`을 대상으로 공개를 명시한 수동 실행에서 같은 커밋의 Jekyll 빌드와 PDF를 하나의 Pages 아티팩트로 배포한다. 빌드·PDF 생성·검증·검사 중 하나라도 실패하면 배포 job을 건너뛴다. `main` 반영과 PR에서는 검사를 수행한다. 공개를 끌 때는 GitHub Pages의 게시 취소를 사용한다.
- **FR-056**: 기획 문서 폴더(`docs/001-*` 등 `docs/NNN-*`)와 저장소 내부 파일은 사이트 빌드 결과에 포함되지 않아야 하며, 기획 폴더 원본이 다른 경로(`permalink` 지정 등)로 출력돼도 검출해 실패시킨다(기획 문서 고유 표식 검사).

**비기능**

- **FR-060**: 홈·프로젝트 목록·상세(긴 링크·표 포함)·자기소개서 각각의 360px·768px·1280px에서 페이지 전체 가로 스크롤이 없고, 메뉴 세 항목이 한 줄 또는 두 줄에 보인다.
- **FR-061**: 키보드만으로 메뉴 → **PDF로 저장** → 편집 도구 순으로 이동할 수 있고 포커스가 명확히 보인다.
- **FR-062**: 디자인 값(글꼴 Pretendard Variable·시스템 대체, 색, 본문 폭, 간격)은 `planning/05`와 디자인 산출물을 따른다. 글꼴 파일과 라이선스는 `docs/assets/fonts/`에 둔다.
- **FR-063**: 코드 행동 변경은 테스트 작성과 의도한 실패(Red) 확인 → 최소 구현(Green) → 리팩터링·회귀 순서로 진행한다(SDD/TDD).

### Key Entities

- **이력서 원고**(`docs/_data/resume.yml`): profile, experience[], featured_project_ids[], skills[], activities[], education[], certifications[]. 상세는 [data-model.md](data-model.md).
- **프로젝트 원고**(`docs/projects/<slug>.md`): id, title, permalink, sample, stack, llm_topics, summary + 본문.
- **인쇄 블록**: `data-print-block` ID, 표시 이름, 첫 출력 여부.
- **인쇄 배치 저장본**: version, savedAt, blocks.

## Success Criteria *(mandatory)*

- **SC-001**: 네 종류 주소(홈·목록·상세 2편·자기소개서)가 `/blueseo-resume/` 접두사에서 직접 열리고 링크 검사 실패 0건(CI 로그로 확인).
- **SC-002**: 네 페이지 × 360·768·1280px 12조합 각각에서 페이지 전체 가로 스크롤 0건과 메뉴 2줄 이내(Playwright `scrollWidth <= clientWidth`, 메뉴 항목 박스 y 종류 수, 조합별로 두 결과 기록).
- **SC-003**: 같은 커밋의 홈과 `resume.pdf`에서 FR-022(c) 정규화 본문 불일치 0건, (d) 링크 집합 차이 0건. 문장·연락처 변경 fixture에서도 양쪽에 반영.
- **SC-004**: `sample: true` 제목의 `(더미)` 접두사가 다섯 출력(목록·상세·홈·기본 PDF·편집 PDF)에서 접두사 없는 샘플 fixture 1회, 이미 있는 샘플 fixture 1회, 실제 프로젝트로 대표 ID를 교체한 fixture 0회(세 fixture × 다섯 출력 결과 기록, PDF 두 종은 T029·T036 자동 생성본).
- **SC-005**: 인쇄 편집 시나리오(US5·US6 수용 시나리오)의 자동 E2E 통과, Windows Chrome·Edge **각각** 수동 PDF 점검표([quickstart.md](quickstart.md) §3)의 필수 항목 전부 통과. 실패·미확인 항목이 있으면 재검수 대상이며 배포 관문(T046)으로 넘어가지 않는다.
- **SC-006**: 깨진 내부 링크 fixture와 없는 대표 ID fixture에서 검사가 실패하고, 정상 원고에서는 통과하며 `(더미)` 요약이 생성된다.
- **SC-007**: 배포와 같은 `needs`·조건 구조를 쓰는 배포 대체(dry-run) job이 정상 PDF 실행에서는 실행되고 PDF 검증 실패를 주입한 실행에서는 건너뛰어진다(두 실행 결과를 증거로 기록).

## Assumptions

- 배포 대상은 프로젝트 저장소 `SeoYoung-like/blueseo-resume`이며 공개 주소는 `https://seoyoung-like.github.io/blueseo-resume/`이다(`git remote -v`로 확인한 사실, Pages 설정은 미확인).
- 첫 버전 원고는 `content-drafts/`를 그대로 이관한다. 실명·연락처·기간·성과는 확인된 값이 오면 교체한다.
- Pages Source를 **GitHub Actions**로 바꾸는 설정과 실제 공개 배포는 배포 관문에서 사용자 확인 후 진행한다.
