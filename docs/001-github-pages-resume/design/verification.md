# 시안 검수 · D1 / r4

2026-12-11 · Windows x64 빌드 26300 · Playwright 1.60.0, Chromium 148.0.7778.96 · `http://127.0.0.1:4179/blueseo-resume/`

## 화면

[화면 크기별 모아 보기](evidence/overview.png) · [상태와 인쇄 모아 보기](evidence/states.png)

| 제출 화면 | 360×800 | 768×900 | 1280×900 | 직접 진입·활성 메뉴 |
|---|---|---|---|---|
| 홈 | [360px](evidence/screens/360-home.png) | [768px](evidence/screens/768-home.png) | [1280px](evidence/screens/1280-home.png) | 홈(이력서) |
| 프로젝트 목록 | [360px](evidence/screens/360-projects.png) | [768px](evidence/screens/768-projects.png) | [1280px](evidence/screens/1280-projects.png) | 프로젝트 |
| 문서 검색 상세 | [360px](evidence/screens/360-project-rag.png) | [768px](evidence/screens/768-project-rag.png) | [1280px](evidence/screens/1280-project-rag.png) | 프로젝트 |
| 문의 분류 상세 | [360px](evidence/screens/360-project-triage.png) | [768px](evidence/screens/768-project-triage.png) | [1280px](evidence/screens/1280-project-triage.png) | 프로젝트 |
| 자기소개서 | [360px](evidence/screens/360-about.png) | [768px](evidence/screens/768-about.png) | [1280px](evidence/screens/1280-about.png) | 자기소개서 |
| 인쇄 편집기 | [360px](evidence/screens/360-editor.png) | [768px](evidence/screens/768-editor.png) | [1280px](evidence/screens/1280-editor.png) | 편집기 제목 |

| 상태 | 캡처와 조작 증거 |
|---|---|
| 홈 연락처 혼재·키보드 포커스 | [긴 더미 이메일과 검수용 활성 링크](evidence/screens/360-home-mixed-contact.png) · [PDF로 저장 포커스](evidence/screens/1280-home-keyboard-focus.png) |
| 프로젝트 0/1/2개, 썸네일 유무 | [빈 목록](evidence/screens/360-projects-empty.png) · [1개 목록](evidence/screens/768-projects-single.png) · [홈 1개](evidence/screens/768-home-single.png) · [썸네일 1개와 없는 카드](evidence/screens/768-projects-thumbnail.png) · [원고의 썸네일 없는 두 카드](evidence/screens/768-projects.png) |
| 상세의 긴 링크·표·코드 블록 | [문서 검색](evidence/screens/360-stress-sample-policy-rag.png) · [문의 분류](evidence/screens/360-stress-sample-support-triage.png) |
| 첫 항목·0mm·안내 | [360px 도구와 첫 항목](evidence/screens/360-editor.png) · [1280px 도구와 첫 항목](evidence/screens/1280-editor.png) |
| 선택·미저장·상한 | [8mm, 저장되지 않은 변경](evidence/screens/1280-editor-dirty-8mm.png) · [24mm와 증가 제한](evidence/screens/1280-editor-max-24mm.png) |
| 임시저장·수동 페이지 시작 | [저장됨과 수동 페이지 시작 표시](evidence/screens/1280-editor-saved-break.png) |
| 저장 실패·복구 | [360px 저장 제한 안내와 인쇄 행동](evidence/screens/360-editor-storage-error.png) |

- 공개 페이지 5개 × 3폭의 실측에서 스크롤 폭/뷰포트 폭은 360/360, 768/768, 1280/1280px였고 메뉴는 각각 한 줄이다. 두 상세의 360px 표는 내부 326/528px, 코드 영역은 내부 326/1016px로 자체 스크롤된다. 두 상세와 왕복 탐색, 로컬 자산·문서 접두사를 확인했다.
- 360px 첫 경력 제목의 상단은 571.2px였다. 640px에서 날짜와 제목 x가 16px로 같고 날짜가 위에 있었다. 641px에서 날짜/제목 x가 25/153px이고 날짜 열은 112px였다.
- 편집 도구 44px 이상 조작 영역과 중앙점 hit-test를 검사했다. 360·768px는 도구 다음에 미리보기가, 1280px는 도구 오른쪽에 미리보기가 놓였다. A4 내용 폭은 배율 적용 전 약 687.87 CSS px(182mm)였고, 1280px에서 경력 제목의 추가 8mm 이동은 30.234 CSS px였다. 좁은 화면의 520px 높이에서 키보드 포커스 가림을 검사했다.
- 키보드 탐색, 제목 포커스, 배경 비활성, Tab 순환, Esc/닫기 복귀, 폭 변경 이후 선택 유지, 0·2·8·24mm, 첫 항목 나눔 억제, 같은 탭과 새로고침 복원, 블록 순서 변경 후 ID 복원, 잘못된 값과 차단 예외, 초기화, 인쇄 후 편집 유지(스텁), JS 비활성에서 공개 본문과 기본 PDF 다운로드를 실행했다.
- 화면 실측 대비는 본문/흰색 **17.85:1**, 보조/흰색 **7.58:1**, 강조 및 포커스/흰색 **6.70:1**, 포커스/작업판 **5.79:1**, 컨트롤 경계/흰색 **4.76:1**, 비활성 문구/연한 배경 **7.24:1**, 저장 실패 문구/연한 적색 **7.60:1**이었다. [브라우저 원시 실측](evidence/browser-measurements.json) · [대비 계산값](evidence/pdf-measurements.json)

## 인쇄

| 사례 | PDF와 렌더 | 실측 |
|---|---|---|
| 기본 및 공개 본문 비교 | [기본 PDF](preview/blueseo-resume/resume.pdf) · [1장 렌더](evidence/screens/resume-default-p1.png) · [웹 추출 텍스트](evidence/resume-web-text.txt) | 1장. 모든 페이지는 594.96×841.92pt. CSS 14mm와 일치하는 왼쪽 시작 x 39.75pt, 나머지 14mm 인쇄 영역 밖의 글자 없음. |
| 편집 배치 | [Chromium 편집 PDF](evidence/resume-edited.pdf) · [편집 1장](evidence/screens/resume-edited-p1.png) · [편집 2장](evidence/screens/resume-edited-p2.png) | 경력 제목 y 216.583→239.083pt. 차이 22.500pt(7.938mm). 다른 항목인 고객 문의 분류 프로젝트가 2장 첫 줄로 이동했다. |
| 긴 경력과 제목 보호 | [긴 경력 PDF](evidence/resume-long.pdf) · [제목과 첫 불릿](evidence/screens/resume-long-p2.png) · [이어서 흐르는 본문](evidence/screens/resume-long-p3.png) | 3장. 경력 제목과 첫 기여는 함께 2장, 긴 경력의 24번째 줄부터는 3장에 이어졌다. |
| Windows 브라우저 자동 출력 | [Chrome 편집 PDF](evidence/resume-edited-chrome.pdf) · [Edge 편집 PDF](evidence/resume-edited-msedge.pdf) | Chrome 158.0.8127.108 및 Edge 158.0.4370.61의 headless PDF. 각각 2장·7.938mm, 두 번째 프로젝트는 2장 첫 줄. |

기본과 세 편집 PDF에서 웹과 정규화한 본문·읽기 순서가 일치했다. PDF 추출에서 한글 문장, 프로젝트별 제목 접두사 1회, 원본+복사본 중복 부재, 공개 프로젝트 링크 두 개, 화면 도구 미포함과 비어 있는 페이지 0장을 확인했다. 시안 초기 편집 PDF에서는 선택 스타일에 필요한 화면용 `position: relative`가 일부 본문 추출 순서를 바꿨다. 인쇄에서는 원래 위치 지정 방식으로 복원한 뒤 같은 비교를 통과했다. [PDF 실측과 SHA256](evidence/pdf-measurements.json)

## 재현과 후속 검수

[시안 열기](design.md#시안-열기)의 로컬 HTTP 서버를 실행한다. 저장 실패, 혼재 연락처, 빈 목록, 썸네일, 긴 주소·코드 화면은 각각 홈의 `?storage=blocked`, `?contacts=mixed`, 목록의 `?projects=empty`·`?thumbnail=1`, 상세의 `?stress=1`로 재현할 수 있다. 대표 한 개는 홈 또는 목록의 `?projects=single`이다.

[검수 스크립트](evidence/verify.cjs)는 Playwright 1.60.0과 Windows Chrome·Edge 채널을 사용한다. `BLUESEO_PLAYWRIGHT`로 기존 패키지의 절대 경로를 지정할 수 있다. [PDF 검수 스크립트](evidence/check-pdf.py)는 PyMuPDF로 PDF의 크기·문구·순서·링크·좌표를 확인한다. 다음 명령을 저장소 루트에서 실행한다.

```powershell
$env:BLUESEO_PLAYWRIGHT = Join-Path $env:APPDATA 'npm/node_modules/playwright'
node docs/001-github-pages-resume/design/evidence/verify.cjs
uv run --no-project --with pymupdf python docs/001-github-pages-resume/design/evidence/check-pdf.py
```

시안 자동 검수 범위는 위 기록과 같다. 실제 Windows **인쇄 UI에서 PDF 저장·취소**, 복사해 메모장에 붙여넣기, 브라우저 재시작·사용자 사이트 데이터 차단, 실제 링크 클릭·실기기 호환성, Jekyll·CI·Pages는 구현 후 [T044·T045 및 배포 검수](../quickstart.md)에서 확인한다. 독립 디자인 검토는 Herdr 회수 뒤 진행한다.
