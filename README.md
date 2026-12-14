# blueseo-resume

개발자 이력서, 프로젝트 포트폴리오, 자기소개서를 관리하는 저장소입니다. 현재는 원고 초안과 구현 명세가 준비되어 있습니다. 사이트를 구현하면 같은 원고로 웹 이력서와 기본 PDF를 갱신할 계획입니다.

| 수정할 내용 | 파일 |
| --- | --- |
| 프로필, 경력, 기술, 학력, 자격 | [이력서 원고](content-drafts/resume.yml) |
| 프로젝트 소개와 상세 설명 | [프로젝트 초안](content-drafts/projects/) |
| 자기소개서 | [자기소개서 초안](content-drafts/about.md) |
| 이력서·프로젝트·자기소개서 작성 양식 | [콘텐츠 작성 양식](planning/03-콘텐츠-작성-양식.md) |
| 사이트 구현 순서와 검수 기준 | [개발 시작 가이드](planning/07-개발-시작-가이드.md) |

원고를 수정한 뒤 변경 내역을 확인하고, `경력 담당 범위 추가`처럼 수정한 내용을 적어 커밋합니다. `planning/`의 01~03번은 초기 기획과 작성 양식이며, 구현과 배포는 04~07번의 Jekyll과 GitHub Actions 설계를 따릅니다. 예시 원고의 표시값은 `(더미)`로 시작하고, 프로젝트 예시에는 `sample: true`가 있습니다.

## 사이트 원고 수정

공개 사이트와 기본 PDF(`resume.pdf`)는 `docs/`의 원고로 빌드합니다. 위 표의 `content-drafts/`는 이관 전 초안이며 사이트 빌드에는 쓰이지 않습니다.

| 작업 | 수정할 파일 | 방법 |
| --- | --- | --- |
| 이력서 수정 | [docs/_data/resume.yml](docs/_data/resume.yml) | 프로필·연락처·소개, 경력(`experience`), 기술·활동·학력·자격, 대표 프로젝트 순서(`featured_project_ids`) |
| 자기소개서 수정 | [docs/about.md](docs/about.md) | 맨 위 `---` 사이의 설정은 그대로 두고 아래 본문만 고칩니다 |
| 프로젝트 추가 | [docs/projects/](docs/projects/) | 기존 프로젝트 파일을 복사해 `<id>.md`로 저장하고 `id`, `title`, `permalink: /projects/<id>/`, `summary`, 본문(`## 문제`부터)을 바꿉니다. 목록과 홈에 보이려면 `featured_project_ids`에 같은 `id`를 넣습니다 |

필드 규칙 전체는 [데이터 모델](docs/001-github-pages-resume/data-model.md)에 있습니다.

### 예시 원고 교체 규칙

- `(더미)`로 시작하는 값은 예시입니다. 실제 내용으로 바꿀 때 `(더미)`를 지웁니다. 연락처와 외부 링크는 `(더미)`로 시작하는 동안 링크 없이 글자로만 표시되고, 실제 주소로 바꾸면 링크가 됩니다.
- 프로젝트의 `sample: true`는 예시 프로젝트라는 표시입니다. 제목에 `(더미)`가 없어도 목록·상세·홈·두 PDF에서 `(더미) `가 한 번 붙습니다. 실제 프로젝트로 바꾸면 `sample: true` 줄을 지우고 제목·요약·본문의 `(더미)`도 지웁니다.
- 대표 프로젝트 교체: `featured_project_ids`에 보일 프로젝트의 `id`를 원하는 순서로 적습니다. 각 값은 `docs/projects/*.md`의 `id`와 글자 그대로 같아야 하며(공백 없음), 없는 ID나 중복은 검사 실패입니다. 목록을 `[]`로 비우면 홈의 대표 프로젝트 섹션과 목록 카드가 숨겨집니다.
- `(더미)`가 남아 있어도 검사는 실패하지 않습니다. Actions 실행 요약의 `(더미)` 표에 파일과 위치(줄 또는 YAML 경로)·문구가 나옵니다.

### 편집 브랜치 → PR → 검사 확인 → `main` 반영

1. **한 파일**: GitHub에서 파일을 열고 연필 버튼으로 고친 뒤, 커밋할 때 새 브랜치를 만들고 PR을 시작하는 항목을 고릅니다.
   **여러 파일**: 저장소 첫 화면에서 `.` 키를 누르면 브라우저 편집기 `github.dev`가 열립니다. 왼쪽 아래 브랜치 이름을 눌러 새 브랜치를 만들고, 파일을 고친 뒤 소스 제어(`Ctrl+Shift+G`)에서 커밋·푸시합니다. 그다음 GitHub에서 `main` 대상 PR을 엽니다.
2. PR을 열면 Actions의 `site` 워크플로([.github/workflows/site.yml](.github/workflows/site.yml))가 단위 테스트 → 사이트 빌드 → 기본 PDF 생성·검증 → 링크 검사 → 원고 검사 → 화면 시험(E2E) → 360px 캡처 순서로 검사합니다. 같은 검사를 다른 브랜치에서 Actions의 **Run workflow**로 직접 실행할 수도 있습니다.
3. 실행 화면의 **Summary**에서 링크 검사, 원고 검사와 `(더미)` 표, 기본 PDF 검증, 360px 모바일 캡처 표를 확인합니다. 마지막 `deploy-dry-run`의 `would deploy` 줄은 검사가 모두 통과했다는 기록이며, PR 실행은 배포하지 않습니다.
4. 같은 화면의 **Artifacts**에서 산출물을 내려받아 확인합니다.

   | 산출물(내려받는 ZIP) | 압축 안의 파일 |
   | --- | --- |
   | `site.zip` | 빌드된 사이트 전체(`index.html`, `projects/`, `about/`, `assets/`, `resume.pdf`) |
   | `resume-pdf.zip` | `resume.pdf`(기본 PDF 다운로드 파일) |
   | `mobile-captures.zip` | `360-home.png`, `360-projects.png`, `360-project-detail.png`, `360-about.png`. 상세 원고와 대표 ID가 모두 없을 때만 상세 캡처 대신 생략 사유 `omitted-project-detail.txt` |

5. 검사가 통과하면 PR을 `main`에 병합합니다. `main`에 반영할 때는 사이트와 PDF를 검증합니다. 공개할 버전은 아래 절차로 직접 게시합니다.

### 사이트 공개 설정

- **공개하기** · 첫 게시 전에 **Settings → Pages**의 Source를 **GitHub Actions**로 지정합니다. **Actions → site → Run workflow**에서 `main`을 선택하고 **GitHub Pages에 이력서 공개**를 체크한 뒤 실행합니다. 같은 커밋의 사이트와 PDF가 모든 검사를 통과하면 게시됩니다.
- **공개 끄기** · 진행 중인 게시 실행이 있으면 먼저 끝났는지 확인합니다. **Settings → Pages**에서 사이트 주소 옆의 메뉴를 열고 **Unpublish site**를 선택합니다. 저장소 파일과 설정은 유지됩니다. 다시 공개할 때는 같은 수동 실행을 사용합니다. [GitHub Pages 게시 취소](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site)

### 검사 실패 시 조치

| 실패한 단계 | 요약·로그에 보이는 내용 | 조치 |
| --- | --- | --- |
| 원고 검사 | `missing-featured-id` 대표 ID와 위치 | `featured_project_ids`의 오타를 고치거나 같은 `id`의 `docs/projects/<id>.md`를 추가합니다 |
| 원고 검사 | `duplicate-featured-id`, `duplicate-project-id` | 대표 ID는 한 번만 적고, 프로젝트 `id`는 서로 다르게 바꿉니다 |
| 원고 검사 | `invalid-project-id`, `missing-project-id` | 프로젝트 `id`의 공백을 지우거나 맨 위 설정에 `id`를 넣습니다 |
| 원고 검사 | `parse-error`와 행 번호 | 그 행의 들여쓰기(스페이스 2칸), 따옴표 짝, `키: 값`의 콜론 뒤 공백을 확인합니다 |
| 링크 검사 | 원본 페이지·속성·대상과 `missing` | 원고 Markdown 링크의 경로를 실제 페이지로 고칩니다(사이트 안 주소는 `/blueseo-resume/`로 시작) |
| 링크 검사 | `missing-fragment` | `#` 뒤 이름이 대상 페이지에 있는지 확인합니다 |
| 링크 검사 | `unprefixed`, `planning-leak` | 템플릿·설정 문제입니다. 개발 담당자에게 요약 표를 전달합니다 |
| 기본 PDF 검증 | `text-mismatch`, `missing-link`, `extra-link`, `page-size` | 원고만 고쳤다면 표시된 위치의 문장·링크를 확인하고 다시 커밋합니다. 계속되면 개발 담당자에게 전달합니다 |
| 360px 캡처 | 원고 오류 목록 또는 `페이지 응답 오류 404`와 주소 | 원고 검사와 같은 조치를 하거나, 상세 원고의 `permalink`를 `/projects/<id>/`로 맞춥니다 |
| 화면 시험(E2E) | 실패한 시험 이름 | 원고 길이·구조 변경이 원인인지 확인하고 개발 담당자에게 실행 링크를 전달합니다 |
| 사이트 빌드 | Jekyll 오류의 파일과 행 | 그 파일의 `---` 설정 블록과 Liquid 문법(`{{ }}`, `{% %}`)을 확인합니다 |

### 로컬에서 같은 검사 실행(선택)

Node 24와 Docker가 필요합니다. 저장소 루트에서 실행합니다. Git Bash에서는 `docker run` 앞에 `MSYS_NO_PATHCONV=1`을 붙이고 `${PWD}` 대신 `$(pwd -W)`를 씁니다. 세부 설명은 [quickstart](docs/001-github-pages-resume/quickstart.md)에 있습니다.

```bash
npm ci --no-audit --no-fund
npx playwright install chromium
npm test
docker run --rm -v "${PWD}:/srv/site" -w /srv/site -e BUNDLE_PATH=/srv/site/.bundle/vendor -e BUNDLE_FROZEN=true ruby:3.3-bookworm bash scripts/build-sites.sh
node scripts/build-pdf.mjs --site _site --public https://seoyoung-like.github.io/blueseo-resume/ --out _site/resume.pdf
node scripts/verify-pdf.mjs --pdf _site/resume.pdf --html _site/index.html --public https://seoyoung-like.github.io/blueseo-resume/
node scripts/check-links.mjs --site _site
node scripts/check-content.mjs --docs docs
npx playwright test
node scripts/capture-mobile.mjs --site _site --out captures
```
