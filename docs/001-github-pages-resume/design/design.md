# blueseo-resume 첫 버전 디자인 · D1

2026-12-11 · 기획 r4 · `product / full` · `C2674-20261210-01-design-2-ctx1`

## 시안 열기

- [홈 HTML](preview/blueseo-resume/index.html) · [프로젝트 목록 HTML](preview/blueseo-resume/projects/index.html) · [문서 검색 상세 HTML](preview/blueseo-resume/projects/sample-policy-rag/index.html) · [문의 분류 상세 HTML](preview/blueseo-resume/projects/sample-support-triage/index.html) · [자기소개서 HTML](preview/blueseo-resume/about/index.html)
- [폭별 화면과 상태 캡처](verification.md#화면) · [기본 A4 PDF](preview/blueseo-resume/resume.pdf) · [편집 A4 PDF](evidence/resume-edited.pdf) · [긴 원고 A4 PDF](evidence/resume-long.pdf)
- [토큰과 컴포넌트](design-system.md) · [개발 인계](design-handoff.md) · [레퍼런스와 조사](reference-research.md) · [폰트와 자산](asset-register.md)

저장 및 링크를 재현하려면 저장소 루트에서 아래 명령을 실행하고, 홈에서 **PDF로 저장**을 누른다. 화면 시안의 HTML, CSS, JavaScript, 글꼴과 PDF는 `preview/blueseo-resume/` 아래에 있다. HTML은 원고 초안의 이력서·두 프로젝트 상세·자기소개서로 구성했다.

```powershell
py -3.12 -m http.server 4179 --bind 127.0.0.1 --directory docs/001-github-pages-resume/design/preview
```

[로컬 시안 열기](http://127.0.0.1:4179/blueseo-resume/) · [재현과 측정](verification.md)

## 범위와 결정

고정 입력은 [r4 브리프](../design-brief.md), [명세](../spec.md), [실행 계획](../plan.md), [작업](../tasks.md), [데이터 모델](../data-model.md), [검수 계획](../quickstart.md), [공통 디자인](../../../planning/05-디자인-구현-가이드.md)과 PACKET의 원고다. PACKET의 입력 해시 19개와 모두 일치했다. 제품은 Jekyll 정적 웹과 A4 출력이며, 제작은 Codex Desktop에서 로컬 HTML/CSS로 진행했다.

| 읽는 사람과 과업 | 화면 흐름 |
|---|---|
| 채용 담당자의 첫 검토 | 홈에서 이름·직무·연락처와 소개를 읽고 화면을 크게 내리기 전에 경력의 첫 사례를 찾는다. 기본 PDF는 프로필에서 한 번에 받는다. |
| 프로젝트 검토 | 홈의 목록형 대표작 또는 별도 카드 목록에서 제목과 요약을 읽고 상세로 이동한다. 상세에서 본문과 검증 근거를 읽고 같은 목록으로 돌아간다. |
| 자기소개서 열람 | 공통 메뉴에서 40rem 본문으로 진입해 네 절을 순서대로 읽는다. |
| 이력서 작성자의 출력 편집 | 홈에서 편집기 열기 → 항목 선택 → 여백과 수동 페이지 시작 → 임시저장 또는 인쇄 → 닫고 포커스 복귀. 저장 실패 때에는 현재 조정값으로 인쇄할 수 있다. |

브리프의 위임 범위에서 **전체 화면 편집기**, **홈의 목록형 대표 프로젝트**, **활성 인쇄 링크의 밑줄 표기**를 확정했다. 상단 공통 메뉴는 읽기 공간 확보를 위해 문서와 함께 스크롤한다. 편집기 제목과 닫기는 작업 중에 보이도록 상단에 고정했다. 선택 이유와 연결 요구는 [디자인 기준](design-basis.md)에 있다.

## 창과 전환

| 조건 | 기준 | 시안과 확인 |
|---|---|---|
| 휴대폰 너비 360 CSS px, 터치·키보드 | 공개 페이지 16px 거터, 경력 날짜는 위, 카드 1열. 편집 도구 아래에 축소된 A4 미리보기. | 공개 화면 5개 캡처, 편집기 360×800 및 360×520 키보드. [검수](verification.md) |
| 태블릿 및 중간 창 768 CSS px, 터치·키보드·포인터 | 본문 최대 폭을 유지하고 경력에 날짜 열, 프로젝트 카드 2열. 편집기는 도구부터 세로로 읽는다. | 768×900 캡처, 768×520 키보드. [검수](verification.md) |
| 데스크톱 1280 CSS px, 키보드·포인터 | 편집기 1120px 이상에서 좌측 288px 도구와 우측 A4. 높이 680px 이상에서 도구 고정. | 1280×900 캡처, 1280→360→768→1280에서 선택·나눔 보존. [검수](verification.md) |
| 작은 브라우저 창 | 창 폭 640/641px을 경계로 7rem 날짜 열이 바뀐다. 낮은 창에서는 도구가 문서와 함께 스크롤된다. | 경계 실측과 낮은 창의 키보드 검사. [검수](verification.md) |
| 폴더블 | 별도 자세·힌지 지원은 기획 미지정이다. 창 너비에 따른 일반 웹 배치를 적용한다. | 힌지·시스템 키보드·실기기 및 브라우저 확대 동작은 후속 호환성 검수. |
| A4 세로 | CSS 사방 14mm. 기본/편집/긴 본문에서 동일한 읽기 폭을 사용한다. | Windows 자동 PDF와 텍스트·링크 실측. [검수](verification.md#인쇄) |

## 상태와 준비 기록

| 항목 | 상태 |
|---|---|
| 제품 디자인 | `ready_for_feature_design` · D1의 주요 시안과 공통 기준 작성 및 자체 확인 완료 |
| 결정 | `owner_decision: delegated` · r4 브리프가 위임한 옵션 1~3 및 현재 시안의 표현 범위 |
| 검수 | `visual_verification: verified` · D1 제출 캡처와 자동 PDF의 범위 |
| 리뷰 | `review_status: self_checked` · Herdr 디자인-총괄에서 회수 후 디자인-리뷰로 전달 |
| 구현 후속 | Jekyll 빌드·프로덕션 콘텐츠·수동 Windows 인쇄·브라우저 호환성은 개발과 QA에서 검수 |

준비 실행은 `R-20261210-01/design-D1`이다. 사용자 관리 `.skills-manager/skills` 정본과 호스트 `.codex/skills` 사본의 상대 경로와 파일 SHA256을 비교했다. 별도 배포 인덱스를 찾지 못해 두 로컬 사본 일치를 확인 범위로 기록했다.

| 적용 원문 | 확인값과 적용 범위 |
|---|---|
| design-orchestrator, design-dependency-manager | 각각 11/11, 5/5 파일 일치. PACKET·범위·시안 착수와 호스트 실행 방식 확인 |
| design-reference-collector, design-free-asset-curator | 각각 4/4 파일 일치. 원문·수집 및 자산 계약 적용. 연구·자산·기준 문서 |
| design-system-builder, design-handoff-writer | 각각 3/3 파일 일치. 공통 토큰·실제 작업 ID와 후속 범위 작성 |
| Anthropic frontend-design | `.agents/skills/frontend-design`의 원문을 적용했고, 등록 공식 채널의 패키지 2개 파일을 커밋 `41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f`에서 읽어 후속 렌더링 점검에 적용했다. 로컬 원문에는 문구 차이가 있다. 한 서체로 자료의 위계를 잡고 페이지별 정보 구조와 포커스를 점검했다. [공식 스킬](https://github.com/anthropics/skills/tree/41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f/skills/frontend-design) |
| Superpowers verification-before-completion | 호스트 배포 `7.0.1` 원문의 완료 근거 원칙을 적용했다. 브라우저 출력·PDF 실측은 [검수 기록](verification.md)에 연결했다. |
