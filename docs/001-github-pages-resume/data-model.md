<!-- planning-doc-marker: blueseo-resume-planning -->
# Data Model: GitHub Pages 이력서·포트폴리오 첫 버전 (r4)

원본: `content-drafts/resume.yml`, `content-drafts/projects/*.md`(작업 트리, SHA는 README), planning/04 §3, planning/06 §2.

## 1. 이력서 원고 `docs/_data/resume.yml`

| 경로 | 형 | 필수 | 규칙 |
|---|---|---|---|
| `profile.name` | string | 예 | 미확인 값은 `(더미)`로 시작 |
| `profile.title` | string | 예 | 세부 직무 고정 없음(현재 `개발자`) |
| `profile.summary` | string | 예 | 2~3문장 소개 |
| `profile.contact.email` | string | 아니오 | `(더미)`로 시작하면 텍스트, 아니면 `mailto:` 링크 |
| `profile.contact.github_url` / `blog_url` / `linkedin_url` | string | 아니오 | `(더미)`로 시작하면 텍스트, 아니면 `https://` URL 링크 |
| `experience[]` | list | 아니오 | 비면 섹션 숨김 |
| `experience[].id` | string(slug) | 예 | 고유. `data-print-block="exp-<id>"` 원천 |
| `experience[].context` / `role` / `period` | string | context·role 예, period 아니오 | period 미확인 값은 `(더미)` |
| `experience[].contributions[]` / `results[]` / `technologies[]` | list<string> | 아니오 | 첫 contributions 항목이 `.print-lead`에 포함 |
| `featured_project_ids[]` | list<string> | 아니오 | 대표 프로젝트의 ID·순서 원본. 각 값은 프로젝트 원고 `id`와 일치해야 함(불일치·중복 → 검사 실패, FR-053). 제목·요약 원본은 프로젝트 Markdown |
| `skills[]` / `activities[]` / `education[]` / `certifications[]` | list<string> | 아니오 | 키 없음·빈 목록이면 섹션 숨김 |

## 2. 프로젝트 원고 `docs/projects/<slug>.md`

| front matter | 형 | 필수 | 규칙 |
|---|---|---|---|
| `layout` | `project` | 예(또는 `_config.yml` defaults) | 목록 수집 기준 |
| `id` | string(slug) | 예 | 파일명 slug와 같게 유지. 사이트 내 고유. 일반 페이지에서 사용자 변수로 쓰이는지 T004 확인, 불가 시 `project_id`로 개명(이 문서·README·검사 동시 갱신) |
| `title` | string | 예 | `sample: true`면 출력 시 `(더미) ` 접두사 정확히 1회 |
| `permalink` | `/projects/<slug>/` | 예 | baseurl 제외 경로 |
| `sample` | boolean | 아니오(기본 false) | |
| `summary` | string | 예 | 목록·홈 카드 요약 |
| `stack[]`, `llm_topics[]` | list<string> | 아니오 | 상세 메타 표시 |
| `period`, `role`, `team`, `links.github`, `links.demo`, `thumbnail` | string | 아니오 | 값이 있을 때만 카드·상세에 표시. 링크 값 `(더미)` 규칙 동일 |
| `thumbnail_alt` | string | 아니오 | 썸네일 대체 텍스트. 이미지가 정보를 담으면(화면 시안·도표·결과 그래프) 화면에서 보여 주는 핵심 내용과 결과를 한두 문장으로 쓴다(예: "검색 결과에 시행 중인 버전과 출처가 함께 표시된 화면"). "썸네일"·"이미지"·파일명만 쓰지 않고, 제목·요약을 반복하지 않는다. 제목·요약이 모두 말해 주는 장식용 이미지는 비우거나 키를 두지 않는다 → `alt=""`(스크린리더가 건너뜀) |
| `thumbnail_caption` | string | 아니오 | 상세 이미지 아래 보이는 설명(`figcaption`). 목록 카드에는 표시하지 않는다. 값이 없거나 공백뿐이면 설명을 생략한다. `(더미)` 규칙 동일 |

썸네일 규칙: `thumbnail`이 없거나 공백뿐이면 카드·상세 모두 이미지(`figure`·`img`)와 `thumbnail_caption`을 생략한다. 사이트 경로(`/assets/...`)는 `relative_url`로 baseurl을 붙이고, `http(s)://` 주소는 그대로 쓴다. `id`는 공백 없는 slug이며 앞뒤 공백도 허용하지 않는다(검사 실패 `invalid-project-id`, 대표 ID와 원문 대조).

본문: H1 없이 `## 문제`부터 시작(레이아웃이 제목 렌더링).

## 3. 인쇄 블록 (DOM)

| 블록 ID | 원천 | 표시 이름 |
|---|---|---|
| `profile` | 프로필 헤더 | 프로필 |
| `summary` | profile.summary | 소개 |
| `exp-<experience.id>` | experience[] | `<context> · <role>` |
| `proj-<project.id>` | featured_project_ids[] | 프로젝트 제목(접두사 포함) |
| `section-skills`, `section-activities`, `section-education`, `section-certifications` | 각 목록 | 섹션 제목 |

불변식: 한 문서 안에서 고유, 원고 순서와 무관, 표시 이름 변경에도 ID 불변. 추가 여백은 기본 간격에 더하는 값(`--pe-extra`를 `::before` 높이로 적용)이다. 측정 기준본은 모든 값이 0인 편집 복사본이며 8mm면 선택 블록의 첫 본문과 이후 블록이 8mm 아래로 이동한다. "첫 출력 블록"은 DOM 순서의 첫 블록이며 이 블록에는 `startNewPage`를 적용하지 않는다(저장값은 유지).

## 4. 인쇄 배치 저장본 (`localStorage`)

키: `resume-print-layout:v1:` + `site.baseurl` + `/` (예: `resume-print-layout:v1:/blueseo-resume/`). 사용자 사이트 루트면 `resume-print-layout:v1:/`.

```json
{
  "version": 1,
  "savedAt": "2026-12-10T12:00:00.000Z",
  "blocks": {
    "exp-commerce-live-automation-and-chatbot": { "spaceBeforeMm": 8, "startNewPage": false },
    "proj-sample-support-triage": { "spaceBeforeMm": 0, "startNewPage": true }
  }
}
```

검증 규칙(`parseStored`):

| 상황 | 결과 |
|---|---|
| 키 없음 | 기본 배치, 상태 없음 |
| JSON 파싱 실패, 최상위가 객체 아님, `version !== 1`, `blocks`가 객체 아님 | 전체 기본 배치(손상), 예외 없음 |
| 블록의 `spaceBeforeMm`이 정수 아님·0 미만·24 초과·홀수 | 그 블록 기본값(0, false) |
| 블록의 `startNewPage`가 불리언 아님 | 그 블록 기본값 |
| `savedAt` 누락·문자열 아님·`^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$` 불일치(예: `Thu, 10 Dec 2026 12:00:00 GMT`) 또는 왕복 검사 `new Date(s).toISOString() !== s`(예: `2026-02-30T12:00:00.000Z`) | 유효 블록은 복원, `savedAt: null` → 상태 **저장됨**(시각 생략). 저장기는 `toISOString()`만 사용 |
| 현재 DOM에 없는 ID | 무시(저장 시 제거) |
| 저장 시 기본값(0, false)인 블록 | 저장하지 않음(선택) |

## 5. 편집 상태 전이

```text
closed ──open──▶ open(clean | dirty)
open: 값 변경 → dirty("저장되지 않은 변경")
open: 임시저장 성공 → clean("저장됨 · HH:MM")  | 실패 → dirty + "저장할 수 없음"
open: 초기화 → clean(기본 배치, 저장본 삭제)    | 삭제 실패 → 기본 배치 + "저장할 수 없음"
open: 인쇄 → printing → (afterprint) open(상태 유지)
open: 닫기/Esc → closed(탭 메모리에 편집 중 값 유지, 포커스 → PDF로 저장 버튼)
새로고침 → closed(탭 메모리 소멸, 다음 열기에 저장본 적용)
```

## 6. 검사 보고 형식

- 인쇄 대상 범위: `main#resume`에서 `[data-screen-only]` 요소(두 PDF 버튼·다운로드 링크·편집기)를 뺀 부분. 기본 PDF 본문·링크 검증과 편집 복사본 모두 이 범위를 기준으로 한다.
- `check-content.mjs` 입력: 원고 파일 `docs/_data/resume.yml`, `docs/about.md`, `docs/projects/*.md`만(기획 폴더 제외). 종료 코드: 0 통과, 1 실패(대표 ID 불일치·중복·프로젝트 `id` 없음·공백 포함·중복, 파싱 오류). `(더미)` 목록은 종료 코드에 영향 없음.
- 요약(`$GITHUB_STEP_SUMMARY`, 로컬은 stdout): `| 파일 | 위치(줄 또는 YAML 경로) | 문구 |` 표.
- `check-links.mjs`: 실패 항목 `| 원본 페이지 | 속성 | 대상 | 이유(missing/unprefixed/missing-fragment/planning-leak) |`. 기획 누출 표식: `planning-doc-marker: blueseo-resume-planning`.
