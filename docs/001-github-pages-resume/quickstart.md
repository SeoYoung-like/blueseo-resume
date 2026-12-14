<!-- planning-doc-marker: blueseo-resume-planning -->
# Quickstart & 수동 검수: GitHub Pages 이력서 (r4)

§1 명령의 실제 실행 범위(Windows 11, Node 24.18, Docker `ruby:3.3-bookworm`, 2026-12-13 BATCH-007 B7-F-003 정정):

- Jekyll 빌드 블록은 PowerShell·Git Bash 두 형태를 문서에서 그대로 꺼내 각각 실행했다(T048 F-002). `scripts/build-sites.sh` 블록도 두 형태로 실행했다(T014).
- 잠금 갱신 블록은 Git Bash 형태만 실행했고, PowerShell 형태는 구문 검사만 했다(T048).
- `npm ci`는 T001에서 실행했다. T043 연속 실행은 워크플로와 같은 `npm ci --no-audit --no-fund`를 썼다. `npx playwright install chromium`은 실행하지 않았다. 모든 E2E·PDF는 실행 프로세스에만 지정한 기존 브라우저 캐시(`PLAYWRIGHT_BROWSERS_PATH`, Playwright 1.66.0 Chromium)를 썼다(T001·T010).
- 마지막 공통 블록에서 서빙 예제 줄은 두 셸에서 각각 실행했다(T014 F-004). PDF·검증·검사·E2E·캡처는 개별 작업 증거(T021·T024·T029·T037~T041)와 T043 연속 실행으로 확인했다. T043은 워크플로의 `run` 명령(`--site` 형태)을 `bash`로 실행했고 Jekyll 단계만 Docker로 대체했다. `build-pdf.mjs --url`·`check-links.mjs --prefix` 줄을 문서 그대로 실행한 기록은 없다. `capture-mobile.mjs --base`는 E2E가 빈 포트 주소로 실행한다(T038). 이 블록을 PowerShell에서 실행한 기록은 서빙 예제 외에는 없다.

같은 순서를 GitHub Actions(`.github/workflows/site.yml`)에서 실행한 결과와 §2 PR 검토 절차는 원격 실행 전이라 `unverified`다(T042). 실행 결과는 tasks.md의 evidence에 기록한다.

## 1. 로컬 준비

Node 준비와 단위 테스트(PowerShell·Git Bash 공통):

```bash
npm ci
npx playwright install chromium
npm test                         # 단위 테스트(Ruby 불필요)
```

Jekyll 빌드(T006 확정, 2026-12-12): Docker 공식 `ruby:3.3-bookworm` 이미지를 쓰며 전역 Ruby를 설치하지 않는다. CI 전용 경로는 개발 루프에 쓰지 않는다. 저장소 루트에서 실행하고, gem은 무시 대상 `.bundle/vendor`에 설치되며 `Gemfile.lock`을 고정 사용한다(`BUNDLE_FROZEN=true`).

PowerShell:

```powershell
docker run --rm -v "${PWD}:/srv/site" -w /srv/site -e BUNDLE_PATH=/srv/site/.bundle/vendor -e BUNDLE_FROZEN=true ruby:3.3-bookworm bash -lc "set -euo pipefail; bundle install; bundle exec jekyll build --source docs --destination _site --baseurl /blueseo-resume"
```

Git Bash(Windows):

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/srv/site" -w /srv/site -e BUNDLE_PATH=/srv/site/.bundle/vendor -e BUNDLE_FROZEN=true ruby:3.3-bookworm bash -lc 'set -euo pipefail; bundle install; bundle exec jekyll build --source docs --destination _site --baseurl /blueseo-resume'
```

E2E용 빌드(T010 확정, 2026-12-13): `scripts/build-sites.sh`가 같은 컨테이너에서 기본 사이트 `_site/`와 원고 fixture 사이트 `_site-<이름>/`(`tests/fixtures/sites/<이름>/`, 목록은 `tests/fixtures/README.md`)를 함께 빌드한다. fixture마다 빌드에 쓴 원고(`_data`·`about.md`·`projects/`)는 `_fixture-docs/<이름>/`에 남아 캡처 시험이 같은 원고로 검사기를 실행한다(무시 대상). `npx playwright test` 전에 실행한다.

```powershell
docker run --rm -v "${PWD}:/srv/site" -w /srv/site -e BUNDLE_PATH=/srv/site/.bundle/vendor -e BUNDLE_FROZEN=true ruby:3.3-bookworm bash scripts/build-sites.sh
```

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/srv/site" -w /srv/site -e BUNDLE_PATH=/srv/site/.bundle/vendor -e BUNDLE_FROZEN=true ruby:3.3-bookworm bash scripts/build-sites.sh
```

`Gemfile`을 바꾼 경우에만 `BUNDLE_FROZEN` 없이 잠금을 갱신한다.

```powershell
docker run --rm -v "${PWD}:/srv/site" -w /srv/site -e BUNDLE_PATH=/srv/site/.bundle/vendor ruby:3.3-bookworm bash -lc "bundle lock --add-platform x86_64-linux"
```

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/srv/site" -w /srv/site -e BUNDLE_PATH=/srv/site/.bundle/vendor ruby:3.3-bookworm bash -lc 'bundle lock --add-platform x86_64-linux'
```

사이트 서빙·PDF·검사·E2E(PowerShell·Git Bash 공통). 서빙 예제는 기본값과 같은 `--prefix`를 쓰지 않으므로 두 셸에서 그대로 실행된다. Git Bash에서는 `/`로 시작하는 인자(`--prefix /blueseo-resume/`)가 `C:/Program Files/Git/blueseo-resume/`처럼 Windows 경로로 바뀌므로, 다른 접두사를 지정하거나 `--prefix`가 있는 다른 명령을 실행할 때는 명령 앞에 `MSYS_NO_PATHCONV=1`을 붙인다. `npx playwright test`는 서버를 따로 띄우지 않고 빌드된 `_site*`를 시험마다 빈 포트에서 서빙한다(`tests/e2e/support/site.mjs`). 기본 PDF: 빌드 뒤 `_site/resume.pdf`를 먼저 만든다. 서버 없이 `node scripts/build-pdf.mjs --site _site --public https://seoyoung-like.github.io/blueseo-resume/ --out _site/resume.pdf`로도 만들 수 있다(같은 프로세스에서 빈 포트로 서빙). `tests/e2e/pdf-default.spec.mjs`의 다운로드 시험은 이 파일이 있어야 통과한다. 검증 종료 코드는 0 통과·1 실패·2 인자 오류, `--url-notation`은 `none`(D2 옵션 3, 기본)·`append`다.

```bash
node scripts/serve-site.mjs --root _site --port 4173   # 접두사 기본값 /blueseo-resume/
node scripts/build-pdf.mjs --url http://127.0.0.1:4173/blueseo-resume/ --public https://seoyoung-like.github.io/blueseo-resume/ --out _site/resume.pdf
node scripts/verify-pdf.mjs --pdf _site/resume.pdf --html _site/index.html --public https://seoyoung-like.github.io/blueseo-resume/
node scripts/check-links.mjs --site _site --prefix /blueseo-resume/
node scripts/check-content.mjs --docs docs
npx playwright test
node scripts/capture-mobile.mjs --base http://127.0.0.1:4173/blueseo-resume/ --out captures
```

## 2. PR 검토 절차(작성자)

1. README의 경로에서 원고 수정 → 편집 브랜치 커밋 → PR.
2. Actions 실행 요약에서 검사 결과와 `(더미)` 위치 표 확인.
3. 실행 화면 Artifacts에서 `site`(웹 빌드), `resume-pdf`(압축 안 `resume.pdf`), `mobile-captures`(압축 안 `360-home.png`·`360-projects.png`·`360-project-detail.png`·`360-about.png`)를 내려받아 확인. 상세 캡처는 첫 대표 프로젝트(`featured_project_ids` 첫째)다. 대표 목록이 비어도 상세 원고(`docs/projects/*.md`)가 있으면 파일 이름순 첫 상세 원고로 4장을 만든다. 상세 원고와 대표 ID가 **모두** 없을 때만 `360-project-detail.png` 대신 생략 사유 `omitted-project-detail.txt`가 같은 압축에 들어간다(3장+사유, `scripts/capture-mobile.mjs`). 대표 ID에 상세 원고가 없거나 상세 페이지가 404이면 캡처 단계가 실패한다.
4. 실패 시 요약의 원본 페이지·대상·ID를 고쳐 다시 커밋.

## 3. Windows Chrome·Edge 수동 PDF 점검표 (T044)

Chrome과 Edge **각각** 전 항목을 수행하고 항목마다 통과/실패/미확인과 근거(캡처·PDF 경로)를 기록한다. 브라우저 버전 / Windows 빌드 / 사이트 주소도 기록. **통과 기준**: 두 브라우저 모두 모든 항목 통과. 실패·미확인이 하나라도 있으면 수정 후 그 브라우저에서 재검수하며 배포 관문(T046)으로 넘기지 않는다.

- [ ] 기본 인쇄(Ctrl+P, 편집기 닫힘): 메뉴·버튼 없음, A4 세로, 사방 여백 14mm 표시.
- [ ] **기본 PDF 다운로드** 파일과 웹 홈의 문장 일치(경력 기여·소개·프로젝트 제목).
- [ ] 기준본: **PDF로 저장** → 모든 값 0 → **인쇄 / PDF 저장**으로 기준 PDF 저장.
- [ ] 여백 사례: 블록 A에만 8mm(나눔 없음) → **임시저장** → 인쇄 PDF 저장.
- [ ] 나눔 사례: 블록 B에만 **새 페이지에서 시작** → 인쇄 PDF 저장.
- [ ] 기준 PDF 대비 여백 사례: A의 첫 줄(제목)과 이후 블록이 8mm 아래(PDF 뷰어 측정 또는 겹쳐 보기), A 이전 블록 위치 동일. 나눔 사례: B가 새 장에서 시작. 두 사례 모두 맨 앞·불필요한 빈 장 없음.
- [ ] 제목이 페이지 하단에 닿는 경우 제목과 첫 본문이 함께 넘어감(긴 원고 fixture 사이트 또는 여백 조절로 재현).
- [ ] PDF에서 한글 텍스트 선택·복사 후 메모장에 붙여 깨짐 없음.
- [ ] 기본 PDF와 편집 PDF의 링크 대상 목록이 같고 모두 공개 주소(`https://seoyoung-like.github.io/blueseo-resume/...`) 또는 실제 연락처다(로컬 미리보기에서 저장한 편집 PDF 포함).
- [ ] 두 PDF 모두 `sample` 프로젝트 제목이 `(더미) `로 한 번 시작(실제 사이트 원고 기준. 접두사 없는 샘플·실제 프로젝트 교체 fixture는 T029·T036 자동 PDF로 확인).
- [ ] 인쇄 창 취소 → 편집 화면·값 유지.
- [ ] 편집 닫기 → 공개 이력서, 포커스가 **PDF로 저장**에 있음(키보드 Tab 위치로 확인).
- [ ] 브라우저 재시작 후 다시 열어 저장 배치 복원.
- [ ] 개발자 도구에서 저장 키 값을 `{bad`로 바꾼 뒤 열기 → 기본 배치, 오류 없음.
- [ ] 사이트 데이터 차단(사이트 설정에서 쿠키·사이트 데이터 차단) → 열기·조절·인쇄 가능, 저장 실패 표시.
- [ ] 조합 복원: 블록 A 8mm + 블록 B 새 페이지를 함께 **임시저장** → 브라우저 재시작 후 두 값 모두 복원되고 인쇄 PDF에 둘 다 반영(위치 판정은 위 개별 사례 기준).
- [ ] **기본 배치로 초기화** → 다시 열어도 기본.

## 4. 열람 점검 (T045)

데스크톱 Safari·Firefox, iOS Safari, Android Chrome: 세 페이지·상세 직접 진입, 메뉴, 가로 스크롤 없음, 터치 조작. Safari·Firefox는 브라우저 인쇄 가능 여부와 줄바꿈 위치만 기록. 미보유 환경은 "미확인"으로 남긴다.

## 5. 배포 후 확인 (T047)

게시와 게시 취소는 [README의 사이트 공개 설정](../../README.md#사이트-공개-설정)을 따른다.

`https://seoyoung-like.github.io/blueseo-resume/`, `/projects/`, `/projects/sample-policy-rag/`, `/projects/sample-support-triage/`, `/about/`, `/resume.pdf`를 직접 열고 새로고침. 두 PDF 안의 상세 링크를 눌러 배포된 상세 페이지가 열리는지 확인. CSS·글꼴(Pretendard 적용 여부 개발자 도구 확인)·메뉴 활성·PDF 다운로드·편집기 저장 복원 확인. 원고 한 문장 변경 배포 후 웹·PDF·편집기 모두 새 문장 확인(planning/04 시나리오 5).
