// 이력서 전용(FR-023, US4 AS5): 인쇄 아이콘과 1120px 이상의 구역 링크 강조. defer로 읽는다.
// 인쇄 아이콘은 현재 본문의 브라우저 인쇄 미리보기를 연다(window.print). 저장소·화면 배치·본문은 바꾸지 않는다.
// 스크립트가 없으면 인쇄 아이콘은 hidden 그대로이고, 브라우저 자체 인쇄 명령은 같은 인쇄 스타일을 쓴다.
const printButton = document.getElementById('print-resume');
if (printButton) {
  printButton.addEventListener('click', () => window.print());
  printButton.hidden = false;
}

// 구역 링크: 대상 제목이 없는 링크는 숨기고(서버가 같은 조건으로 만들므로 방어용), 스크롤 위치에 맞는 하나만 aria-current="location"으로 둔다.
const sections = [...document.querySelectorAll('.resume-toc a')]
  .map((link) => ({ link, heading: document.getElementById(link.hash.slice(1)) }))
  .filter(({ link, heading }) => {
    if (!heading) link.closest('li').hidden = true;
    return heading;
  });

let activeTocLink = document.querySelector('.resume-toc [aria-current]');

function updateToc() {
  if (sections.length === 0) return;
  const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const current = atBottom
    ? sections.find(({ link, heading }) => link.hash === window.location.hash && heading.getBoundingClientRect().top >= 0)
      ?? sections.at(-1)
    : sections.findLast(({ heading }) => heading.getBoundingClientRect().top <= 96)
      ?? sections[0];
  if (!current || current.link === activeTocLink) return;
  activeTocLink?.removeAttribute('aria-current');
  activeTocLink = current.link;
  activeTocLink.setAttribute('aria-current', 'location');
}

window.addEventListener('scroll', updateToc, { passive: true });
window.addEventListener('resize', updateToc);
window.addEventListener('hashchange', updateToc);
updateToc();
