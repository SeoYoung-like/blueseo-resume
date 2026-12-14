# D2 검수 · 기획 r4

[D2 수정 기준](design-d2.md) · [D1 발견과 완료 조건](../design-review.md#발견) · 2026-12-12 KST.

## 인쇄와 페이지 경계

Playwright 1.60.0 및 Chromium 148.0.7778.96, 1280×900 CSS px, A4 세로 14mm 조건으로 D1과 D2를 다시 출력했다. 소개 뒤에 검수용 빈 요소를 두고 경력의 첫 묶음을 비교했다. 경력 뒤에 같은 요소를 두고 대표 프로젝트의 첫 묶음을 비교했다. 각 빈 요소는 150에서 240mm까지 2mm 단위의 46가지 높이다. 두 섹션에 대해 기본과 편집본 0·8·24mm를 각각 출력했다. 저장값과 수동 나눔은 시안 UI를 조작해 만들었다.

### 수정 전후 결과

| 섹션 | D1 제목과 첫 본문 분리 · 기본/0/8/24mm | D2 분리 · 기본/0/8/24mm | 기본과 0mm의 페이지별 텍스트 차이 · D1 → D2 |
|---|---|---|---|
| 경력 | 0/12/16/24 (각 46개) | 0/0/0/0 | 15 → 0 |
| 대표 프로젝트 | 0/3/3/3 (각 46개) | 0/0/0/0 | 3 → 0 |

각 개정에서 경계 PDF 368개와 일반·수동 나눔 PDF 19개를 생성했다. D2의 첫 경력·첫 프로젝트·두 번째 프로젝트 각각에서 0·8·24mm와 수동 나눔을 조합한 9개 사례 모두 지정한 묶음이 새 장의 첫 줄에 있고 빈 장이 없었다. 일반 편집본에서 경력 항목 제목은 0mm 대비 8mm 설정에서 **7.938mm**, 24mm 설정에서 **24.077mm** 이동했다. 수동 나눔과 조합한 경우를 포함해 모든 측정 오차가 0.25mm 이내였다.

| 검수 | PDF와 실측 파일 |
|---|---|
| 기본 및 편집 0·8·24mm | [기본 A4](evidence/pdf-cases/profile-base-steady-0.pdf) · [0mm](evidence/pdf-cases/career-0-steady-0.pdf) · [8mm](evidence/pdf-cases/career-8-steady-0.pdf) · [24mm](evidence/pdf-cases/career-24-steady-0.pdf) |
| 경력 첫 항목에서 수동 나눔 | [0mm](evidence/pdf-cases/career-0-break-0.pdf) · [24mm 함께 적용](evidence/pdf-cases/career-24-break-0.pdf) |
| 대표 프로젝트 첫 항목에서 수동 나눔 | [0mm](evidence/pdf-cases/projects-0-break-0.pdf) · [24mm 함께 적용](evidence/pdf-cases/projects-24-break-0.pdf) |
| 두 번째 프로젝트 수동 나눔 | [0mm](evidence/pdf-cases/second-0-break-0.pdf) |
| 경계 예시 · 소개 뒤 194mm | [기본](evidence/pdf-cases/career-base-sweep-194.pdf) · [편집 0mm](evidence/pdf-cases/career-0-sweep-194.pdf) · [편집 24mm](evidence/pdf-cases/career-24-sweep-194.pdf) |
| 전체 페이지 단위 텍스트 해시, 제목과 첫 본문 좌표, 수동 나눔 첫 줄 | [D1과 D2 원시 실측](evidence/pagination.json) |
| 일반 원고 A4와 링크·읽기 순서 | [기본과 편집 실측](evidence/pdf-measurements.json) · [Windows Chrome](evidence/resume-edited-chrome.pdf) · [Windows Edge](evidence/resume-edited-msedge.pdf) |
| 긴 원고 | [전체 PDF](evidence/resume-long.pdf) · [2장 제목·첫 불릿](evidence/screens/resume-long-p2.png) · [3장 이어지는 본문](evidence/screens/resume-long-p3.png) |
| Q-01 버튼 없이 편집기 열린 상태에서 브라우저 인쇄 | [브라우저 인쇄 경로 PDF](evidence/resume-editor-browser-print.pdf). 24mm와 나눔을 설정한 상태에서 편집 인쇄 버튼을 호출하지 않고 브라우저 인쇄를 실행했을 때 기본 PDF와 같은 페이지 수 및 경력 y 좌표를 확인했다. |

긴 원고 시나리오는 소개 뒤 **195mm의 테스트 공간**, 경력에 **36줄**을 추가해 실제 페이지 경계에 제목을 밀어 넣는다. 결과는 3장이다. 1장의 넓은 공백은 경계 재현을 위한 요소다. 경력 제목과 첫 불릿은 2장에 함께 남고, 3장은 24번째 경력 검수 줄부터 이어진다.

Windows Chrome·Edge 결과는 자동 출력이다. 각 브라우저 인쇄 창에서의 저장·취소 및 한글 복사는 제품 구현 뒤 T044에서 확인한다.

## 화면과 동작

| 범위 | 검수 근거 |
|---|---|
| D1-02 선택 필드가 모두 있는 목록 | [360px](evidence/screens/360-projects-all-fields.png) · [1280px](evidence/screens/1280-projects-all-fields.png) |
| D1-02 선택 필드·캡션이 있는 상세 | [360px](evidence/screens/360-project-rag-all-fields.png) · [1280px](evidence/screens/1280-project-rag-all-fields.png) |
| D1-03 인라인 및 블록 코드 | [360px 상세 스트레스 시안](evidence/screens/360-stress-sample-policy-rag.png). CSS 계산값에 `ui-monospace`가 포함되고 코드 영역 내부 스크롤을 확인했다. |
| D1-04 긴 선택 이름과 상태 | [360px 긴 이름·2mm·저장 오류](evidence/screens/360-editor-storage-error.png) · [1280px 긴 이름과 나눔 켜짐](evidence/screens/1280-editor-saved-break.png). 화살표 공간, 전체 이름 행, 여백 수치와 체크박스를 확인했다. |
| D1-05 선택한 항목으로 이동·복귀 | [360px](evidence/screens/360-editor-preview-jump.png) · [768px](evidence/screens/768-editor-preview-jump.png). 이동 후 선택 묶음이 창에 들어오고, 복귀 후 항목 선택 상자가 포커스를 받는다. |
| 공통 회귀 | [브라우저 실측](evidence/browser-measurements.json). 세 폭에서 공개 페이지 15개 조합과 편집기 3개 폭을 확인했다. 좁은 높이의 키보드 탐색, 지역 저장, 손상/차단, 초기화 및 닫기·인쇄 반환도 다시 실행했다. |

동일 실행 환경에서 D1과 D2가 공통으로 갖는 화면 캡처 30개를 비교했다. 홈·목록·자기소개서 등 변경 범위 밖 18개는 PNG SHA256이 일치했다. 바뀐 12개는 편집기 7개, 코드가 표시되는 상세·스트레스 5개다.

## 재현

D1과 D2의 `preview/` 디렉터리를 각자 HTTP 서버로 제공한다. 제작 검사에는 D1 4181, D2 4182를 사용했다. 스크립트의 PDF 출력 경로를 임시 폴더로 지정한다.

```powershell
$env:BLUESEO_PLAYWRIGHT = Join-Path $env:APPDATA 'npm/node_modules/playwright'
node docs/001-github-pages-resume/design/d2/evidence/boundaries.cjs 'http://127.0.0.1:4181/blueseo-resume/' (Join-Path $env:TEMP 'blueseo-r4-d2-baseline')
node docs/001-github-pages-resume/design/d2/evidence/boundaries.cjs 'http://127.0.0.1:4182/blueseo-resume/' (Join-Path $env:TEMP 'blueseo-r4-d2-revised')
uv run --no-project --with pymupdf python docs/001-github-pages-resume/design/d2/evidence/check-boundaries.py (Join-Path $env:TEMP 'blueseo-r4-d2-baseline') (Join-Path $env:TEMP 'blueseo-r4-d2-revised')
node docs/001-github-pages-resume/design/d2/evidence/verify.cjs
uv run --no-project --with pymupdf python docs/001-github-pages-resume/design/d2/evidence/check-pdf.py
```

증거를 고정한 뒤 재실행할 때에는 스크립트와 출력을 임시 디렉터리에 복사해 원본 해시를 유지한다.
