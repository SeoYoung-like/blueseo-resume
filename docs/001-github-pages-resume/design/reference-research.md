# 레퍼런스 조사 · D1

기획 r4의 지정 후보를 2026-12-11에 확인했다. 질문은 채용 담당자가 첫 화면에서 역할과 경력을 어떻게 찾는지, 썸네일 유무와 관계없이 프로젝트 제목에서 상세로 어떻게 이동하는지, 반복되는 경력 정보를 어떤 간격으로 묶는지였다. 기획의 정확한 URL에서 공개 원문을 열고 al-folio의 이미지 있는 프로젝트와 이미지 없는 프로젝트를 따라갔다. Windows Chromium 1280×900에서 세 데모와 al-folio 상세 진입을 다시 열어 HTTP 200, 제목과 렌더링을 확인했다. 출처 데모의 이미지·콘텐츠는 인계에 복제하지 않았다.

| ID | 실제 관찰 | 채택 범위 |
|---|---|---|
| REF-01 | yowu의 첫 화면은 이름 → 역할 → 연락처로 이어진다. 경력은 시점·조직/역할·기여를 반복하고 기술을 아래에 붙인다. 실사이트 제목 CSS는 Sora/Pretendard 순이다. | 프로필·경력 위계만 참고한다. 시안의 한글·영문은 기획 지정 Pretendard Variable 하나를 쓴다. 초상, 지표, 소개 카드, 테마 코드 미사용. |
| REF-02 | al-folio 목록에서 배경 이미지 있는 카드와 없는 카드가 모두 상세 주소로 열린다. 상세는 제목과 짧은 소개 이후에 프로젝트 내용이 온다. | 별도 프로젝트 목록·상세와 선택 썸네일 구조를 참고한다. 카테고리·데모 사진과 테마 코드 미사용. |
| REF-03 | Modern Resume Theme 경력은 회사·직무·기간과 성과 설명을 항목으로 묶는다. 제목과 본문 안 간격이 항목 간 간격보다 짧다. | 밀도와 항목 묶음의 원칙을 참고하고, 수치는 planning/05의 8~12/24px를 따른다. 테마 코드나 이미지 미사용. |

- REF-01 [실제 이력서](https://resume.yowu.dev/) · [별도 공개 데모의 테마 코드 라이선스](https://github.com/uyu423/resume-nextjs/blob/master/LICENSE)
- REF-02 [목록](https://alshedivat.github.io/al-folio/projects/) · [이미지 있는 카드의 상세](https://alshedivat.github.io/al-folio/projects/1_project/) · [이미지 없는 카드의 상세](https://alshedivat.github.io/al-folio/projects/4_project/) · [코드 라이선스](https://github.com/alshedivat/al-folio/blob/main/LICENSE)
- REF-03 [데모](https://sproogen.github.io/modern-resume-theme/) · [코드 라이선스](https://github.com/sproogen/modern-resume-theme/blob/master/LICENSE)

레퍼런스의 모바일·인쇄·저장 행위는 채택 근거로 사용하지 않았다. 해당 규칙은 r4 브리프, 원 기획, 자체 시안 렌더링에서 추적한다. [채택 기준](design-basis.md) · [자산 등록](asset-register.md)
