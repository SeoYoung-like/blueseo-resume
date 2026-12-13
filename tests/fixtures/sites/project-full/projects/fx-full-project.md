---
id: fx-full-project
title: "선택 필드 전체 프로젝트"
permalink: /projects/fx-full-project/
sample: true
period: "(더미) 2025.03–2025.06"
role: "(더미) 백엔드 개발"
team: "(더미) 개발 3명"
stack:
  - "Spring Boot"
  - "PostgreSQL"
llm_topics:
  - "하이브리드 RAG"
links:
  github: "https://github.com/example-fixture/full-project"
  demo: "(더미) 데모 링크"
thumbnail: "/assets/fixtures/project-thumbnail.png"
thumbnail_alt: "가상 검색 결과의 문서 버전 및 출처"
thumbnail_caption: "(더미) 문서 검색 결과에 시행 중인 버전과 출처를 함께 표시하는 상태"
summary: "fixture: 기간·역할·팀·외부 링크·썸네일과 긴 링크·표·코드 블록을 모두 가진 프로젝트"
---

## 문제

fixture 본문. 인라인 코드 `Recall@5`를 포함한다.

## 긴 링크

<https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html#_retrievalaugmentationadvisor_with_a_very_long_fragment_identifier>

## 표

| 입력 시나리오 | 기대 동작 |
|---|---|
| 신규 장비 보안 등록 방법을 질문한다. IT 매뉴얼 v1과 v2가 등록돼 있다. | 시행 중인 v2의 등록 절차를 요약하고 문서 버전과 절을 출처로 표시한다. |
| AVeryLongUnbrokenTokenWithoutSpacesThatShouldStayInsideTheTableScrollRegionAtNarrowWidths | 표 영역 안에서만 가로로 스크롤된다. |

## 속성 있는 표

<table-of-contents id="fixture-toc">이 요소는 표와 이름 접두사만 같다.</table-of-contents>

<table class="data-table" summary="fixture">
  <thead><tr><th>속성 표 열 A</th><th>속성 표 열 B</th></tr></thead>
  <tbody><tr><td>AnotherVeryLongUnbrokenTokenInsideAnAttributedHtmlTable</td><td>속성이 있는 HTML 표도 자체 스크롤 영역 안에 있어야 한다.</td></tr></tbody>
</table>

## 표 태그 코드

인라인 코드 `<table class="x">`와 코드 블록 안의 표 태그는 감싸지 않는다.

```html
<table class="x"><tr><td>코드 블록 안의 표 태그 리터럴은 스크롤 래퍼로 바뀌지 않아야 하고 이 줄은 360px에서 가로로 스크롤된다</td></tr></table>
```

## 코드

```js
const expectedResult = { document: "IT 매뉴얼", edition: "v2", section: "신규 장비 보안 등록", citation: "장비 등록 절차", note: "가로 스크롤 검수용 긴 줄" };
```
