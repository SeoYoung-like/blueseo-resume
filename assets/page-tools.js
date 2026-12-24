// 모든 페이지 공통: 다크 모드(FR-061, US5). head에서 동기 실행해 첫 화면 전에 테마를 정하고, 버튼은 문서가 준비되면 만든다.
// 저장값은 `light`/`dark` 두 값만 쓰고, 없거나 다른 값이면 시스템 설정을 따른다. 저장소가 막혀도 현재 화면에서는 전환된다.
// 인쇄는 테마와 무관하게 항상 밝은 종이다(다크 변수는 site.css의 screen 매체에만 있다).
(() => {
  const THEME_KEY = 'blueseo-resume:theme';
  const root = document.documentElement;
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

  // 인쇄 매체로 열린 문서에서는 저장값을 읽지 않는다(R1-F-001, FR-020). 기본 PDF 생성기는 인쇄 매체를 먼저 켠 뒤 홈을 열고,
  // 인쇄는 테마와 무관하게 항상 밝은 종이라 저장값이 출력에 쓰일 일도 없다. 사용자가 화면으로 연 문서는 그대로 저장값을 읽는다.
  const printMedia = window.matchMedia('print');
  const openedForPrint = printMedia.matches;

  /** 저장된 선택(light·dark)만 돌려준다. */
  function savedTheme() {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // 저장소 접근이 막힌 브라우저. 이번 화면에서만 전환된다.
    }
    return undefined;
  }

  let preference = openedForPrint ? undefined : savedTheme();

  const currentTheme = () => preference ?? (systemTheme.matches ? 'dark' : 'light');
  let toggle = null;

  function applyTheme() {
    const theme = currentTheme();
    root.dataset.theme = theme;
    if (!toggle) return;
    const dark = theme === 'dark';
    toggle.setAttribute('aria-pressed', String(dark));
    toggle.title = dark ? '라이트 모드로 전환' : '다크 모드로 전환';
  }

  applyTheme();
  systemTheme.addEventListener('change', applyTheme);

  // 인쇄 매체로 열린 문서는 화면으로 바뀌는 첫 순간에 저장값을 한 번 읽는다(R2-F-001). 그 전에 버튼으로 정한 선택은 덮지 않는다.
  if (openedForPrint) {
    printMedia.addEventListener('change', () => {
      if (preference !== undefined) return;
      preference = savedTheme();
      applyTheme();
    }, { once: true });
  }

  function mount() {
    const tools = document.querySelector('.floating-tools');
    if (!tools) return;
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'floating-tool theme-toggle';
    toggle.setAttribute('aria-label', '다크 모드');
    toggle.innerHTML = '<svg class="theme-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 14.1A8.7 8.7 0 0 1 9.9 3.4a8.7 8.7 0 1 0 10.7 10.7Z"/></svg>'
      + '<svg class="theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
    tools.append(toggle);
    toggle.addEventListener('click', () => {
      preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      try {
        window.localStorage.setItem(THEME_KEY, preference);
      } catch {
        // 저장하지 못해도 현재 화면의 테마는 바뀐 상태다.
      }
    });
    applyTheme();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
