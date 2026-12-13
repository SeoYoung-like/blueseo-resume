# 한정 확인 리뷰 요청 RV-R-20261210-01-r3-01

| 항목 | 값 |
|---|---|
| request_id | RV-R-20261210-01-r3-01 |
| run_id / task | R-20261210-01 / C2674-20261210-01-planning-1 |
| round_id | r3 (r2 응답의 partially 8건·신규 R2-01~09 반영 확인. 마지막 확인 라운드) |
| reviewer | 기획-피드백 w2:p7 (같은 대화 유지) |
| planning_mode / revision | full / r2 → r3 |
| 허용 작업 | 읽기 전용. 파일 수정·생성, 설치, 제품 실행, git 조작, 추가 위임 금지. 결과는 이 대화의 최종 메시지로만 |
| 기한 | 30분 |

## 입력

- 고정 r3 입력: `docs/001-github-pages-resume/reviews/r3/input/` + `reviews/r3/SHA256SUMS`
- 비교: `reviews/r2/input/`, r2 원 응답 `reviews/r2/response.md`, 판정표 `review-log.md` 하단(R1 partially 8건, R2-01~09).

## 범위

1. R1-03·09·11·12·13·14·15·16, R2-01~09 각각 resolved / partially / not_resolved.
2. r3 수정으로 생긴 새 불일치 중 **critical/major만** 보고(minor는 있으면 한 줄 목록).
3. 남은 항목 중 사용자 결정이 필요한 것이 있으면 구분해 표시.

## 응답 형식

```text
request_id: RV-R-20261210-01-r3-01
revision: r3
status: completed | blocked(이유)
reviewed_inputs: <해시 확인 여부>
```

| finding | 판정 | 근거(파일:행) | 남은 수정안 |
|---|---|---|---|

new_findings(critical/major): 표 또는 0 / minor 목록: 한 줄씩 또는 없음
