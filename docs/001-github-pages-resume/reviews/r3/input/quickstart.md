# Quickstart & 수동 검수: GitHub Pages 이력서 (r3)

아래 명령은 plan.md 기준이며 구현 전이므로 모두 `unverified`다. 실행 결과는 tasks.md의 evidence에 기록한다.

## 1. 로컬 준비

```bash
npm ci
npx playwright install chromium
npm test                         # 단위 테스트(Ruby 불필요)
# Jekyll 빌드 수단은 T006에서 확정(O-03: Docker 공식 ruby 이미지 권장, 또는 Ruby 설치). CI 전용은 개발 루프에 쓰지 않음. Ruby 설치 시 예:
bundle install && bundle exec jekyll build --source docs --destination _site --baseurl /blueseo-resume
node scripts/serve-site.mjs --root _site --prefix /blueseo-resume/ --port 4173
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
3. 실행 화면 Artifacts에서 `site`(웹 빌드), `resume-pdf`(압축 안 `resume.pdf`), `mobile-captures`(압축 안 `360-home.png`·`360-projects.png`·`360-project-detail.png`·`360-about.png`, 프로젝트가 없으면 상세 생략) 내려받아 확인.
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
- [ ] **기본 배치로 초기화** → 다시 열어도 기본.

## 4. 열람 점검 (T045)

데스크톱 Safari·Firefox, iOS Safari, Android Chrome: 세 페이지·상세 직접 진입, 메뉴, 가로 스크롤 없음, 터치 조작. Safari·Firefox는 브라우저 인쇄 가능 여부와 줄바꿈 위치만 기록. 미보유 환경은 "미확인"으로 남긴다.

## 5. 배포 후 확인 (T047)

`https://seoyoung-like.github.io/blueseo-resume/`, `/projects/`, `/projects/sample-policy-rag/`, `/projects/sample-support-triage/`, `/about/`, `/resume.pdf`를 직접 열고 새로고침. 두 PDF 안의 상세 링크를 눌러 배포된 상세 페이지가 열리는지 확인. CSS·글꼴(Pretendard 적용 여부 개발자 도구 확인)·메뉴 활성·PDF 다운로드·편집기 저장 복원 확인. 원고 한 문장 변경 배포 후 웹·PDF·편집기 모두 새 문장 확인(planning/04 시나리오 5).
