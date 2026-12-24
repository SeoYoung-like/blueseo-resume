// 프로젝트 항목의 포인터 옆 미리보기(T053, FR-005, planning/08). 홈의 대표 프로젝트 행(.project-row)과 목록 카드(.project-card)가 공유한다.
// 내용은 항목 안의 <template data-project-preview>(project-preview.html: 썸네일·팀·기술 스택·LLM 주제 중 값이 있는 것)에서 꺼낸다.
// 템플릿이 없는 항목은 아무 동작도 하지 않는다(표시할 정보가 없으면 패널을 생략). 마우스(호버 가능한 정밀 포인터)에서만 열리고,
// 터치·키보드는 제목 링크로 바로 상세를 연다. 위치·유지·종료 규칙은 design-system.md 동작 절과 같다.
(() => {
  const ENTRY = '.project-row, .project-card';
  const GAP = 14; // 진입점에서 패널까지
  const INSET = 12; // 창 끝과 패널 사이 최소 여백
  const CLOSE_DELAY = 160; // 항목을 벗어난 뒤 패널로 건너갈 시간(ms)
  const LAGGED_CLOSE = 152; // 이벤트 전달이 늦으면 이탈 이벤트 시각 기준으로 이 시간 안에 닫는다(150~200ms 유지)
  const LAG_FRAME = 16; // 한 프레임 이하 지연은 기존 160ms 예약을 그대로 둔다
  const MAX_LAG = 1000; // 비교할 수 없는 값(가짜 시계 등)은 기존 예약으로 돌아간다
  const INPUT_POLL = 4; // 대기 입력 확인 간격(ms). rAF 프레임 pacing과 무관한 제한된 task 양보
  const INPUT_WAIT = 40; // 대기 입력에 양보하는 상한(ms). 마우스를 계속 움직여도 이탈 뒤 200ms 무렵에는 닫는다
  const hoverMedia = window.matchMedia('(hover: hover) and (pointer: fine)');
  const panels = new WeakMap(); // 항목 → 패널(없으면 null)
  let active = null; // { entry, panel }
  let dismissed = null; // Esc·스크롤·크기 변경으로 닫은 뒤에도 포인터가 그 위에 있는 항목. 포인터가 그 항목을 떠나기 전에는 다시 열지 않는다
  let pointer = null; // 마우스의 마지막 위치(창 안). 창을 벗어나면 null
  let closeTimer = 0; // 예약한 종료. 0이면 없다
  let closeToken = 0; // 현재 종료 예약의 세대. 취소·재진입 때마다 올려 늦게 실행된 이전 콜백을 버린다
  let closeDeadline = 0; // 첫 이탈 이벤트 시각 기준 절대 종료 시각(performance.now() 기준)
  let closeStamp = 0; // 첫 이탈 이벤트 시각. 종료 직전 포인터 이동이 그 뒤에 처리됐는지 비교한다
  let closing = false; // 종료를 예약했고 아직 닫거나 취소하지 않았다
  let closeGrace = false; // 지연 보정 경로의 짧은 task 양보가 남아 있다
  let closeWaitUntil = 0; // 대기 입력에 양보하는 중이면 그 끝 시각(performance.now() 기준), 아니면 0

  const sourceOf = (entry) => entry.querySelector(':scope > template[data-project-preview]');
  // 첫 항목의 섹션 제목('대표 프로젝트')은 항목의 자손이지만 진입 영역이 아니다: 여기서는 열지도, 닫힘을 유지하지도 않는다.
  const onSectionTitle = (element) => element.closest('.section-lead-title') !== null;

  /** 템플릿에서 패널을 처음 한 번만 만든다. 화면 전용이며 숨겨 둔다. */
  function panelFor(entry) {
    if (panels.has(entry)) return panels.get(entry);
    const source = sourceOf(entry);
    let panel = null;
    if (source) {
      panel = document.createElement('div');
      panel.className = 'project-preview';
      panel.hidden = true;
      panel.setAttribute('data-screen-only', '');
      const inner = document.createElement('div');
      inner.className = 'preview-panel';
      inner.setAttribute('role', 'group');
      inner.setAttribute('aria-label', source.dataset.label || '미리보기');
      inner.append(source.content.cloneNode(true));
      for (const img of inner.querySelectorAll('img')) img.loading = 'eager'; // 열리는 순간 바로 보이게
      panel.append(inner);
      entry.append(panel);
    }
    panels.set(entry, panel);
    return panel;
  }

  /** 예약한 종료를 취소한다: 진입 영역(항목·패널)에 다시 들어왔거나 지금 닫을 때. 세대를 올려 이미 큐에 들어간 콜백도 버린다. */
  function cancelClose() {
    closeToken += 1;
    clearTimeout(closeTimer);
    closeTimer = 0;
    closing = false;
    closeGrace = false;
    closeWaitUntil = 0;
    closeDeadline = 0;
    closeStamp = 0;
  }

  /**
   * dismiss: 사용자가 닫은 것(Esc·스크롤·크기 변경)이면, 닫은 뒤에도 포인터가 그 항목 위에 있을 때만 떠나기 전까지 다시 열지 않는다.
   * 패널을 먼저 숨기고 포인터 아래 요소를 본다. 패널은 항목의 자식이라 보이는 채로 보면 패널 위 포인터도 항목 안으로 잡힌다.
   * 항목을 벗어나 패널로 가는 틈, 항목 밖(패널 위 포함), 섹션 제목 위에서 닫았다면 억제하지 않아 진입 영역에 다시 들어올 때 바로 열린다.
   */
  function close(dismiss = false) {
    cancelClose();
    if (!active) return;
    const { entry, panel } = active;
    panel.hidden = true;
    panel.style.maxBlockSize = '';
    active = null;
    if (dismiss) {
      const under = pointer && document.elementFromPoint(pointer.x, pointer.y);
      dismissed = under && entry.contains(under) && !onSectionTitle(under) ? entry : null;
    }
  }

  /** 진입점(x, y)에서 14px 떨어진 곳에 둔다. 창 끝과 12px 이상 남기고, 모자라면 반대쪽으로 옮기거나 높이를 제한한다. */
  function place(panel, x, y) {
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    panel.style.maxBlockSize = '';
    const naturalHeight = panel.offsetHeight;
    const below = viewportHeight - y - GAP - INSET;
    const above = y - GAP - INSET;
    const placeBelow = naturalHeight <= below || below >= above;
    panel.style.maxBlockSize = `${Math.max(0, placeBelow ? below : above)}px`;
    const { width, height } = panel.getBoundingClientRect();
    const right = x + GAP;
    const left = right + width <= viewportWidth - INSET ? right : Math.max(INSET, x - GAP - width);
    panel.style.left = `${left}px`;
    panel.style.top = `${placeBelow ? y + GAP : y - GAP - height}px`;
  }

  function open(entry, x, y) {
    cancelClose();
    if (active && active.entry === entry) return; // 같은 항목 안에서 옮기거나 패널로 건너온 경우: 그대로 둔다
    if (dismissed === entry) return; // 닫은 항목은 포인터가 떠났다 돌아오기 전까지 그대로 닫아 둔다
    close();
    const panel = panelFor(entry);
    if (!panel) return;
    active = { entry, panel };
    panel.hidden = false;
    place(panel, x, y);
  }

  /**
   * 포인터가 항목의 진입 영역을 벗어났다: 닫힘 억제를 풀고, 이 항목의 패널이 열려 있으면 유예 뒤에 닫는다.
   * 첫 이탈 이벤트 시각에 절대 종료 시각을 고정한다(150~200ms 유지). 뒤따른 이탈은 시각을 다시 잡지 않고 대기 입력 보호도 건너뛰지 않는다.
   * 다시 들어오면 open()이 세대를 올려 취소한다.
   */
  function leave(entry, event) {
    if (dismissed === entry) dismissed = null;
    if (!active || active.entry !== entry) return;
    if (closing) return;
    const now = performance.now();
    const stamp = event ? event.timeStamp : NaN;
    const lag = Number.isFinite(stamp) ? now - stamp : NaN;
    const comparable = Number.isFinite(lag) && lag >= 0 && lag <= MAX_LAG;
    const delayed = comparable && lag > LAG_FRAME;
    const target = delayed ? LAGGED_CLOSE : CLOSE_DELAY;
    closeDeadline = comparable ? stamp + target : now + CLOSE_DELAY;
    closeStamp = Number.isFinite(stamp) ? stamp : now;
    closing = true;
    closeGrace = delayed && closeDeadline > now;
    const token = closeToken;
    // 이미 종료 시각을 넘겼더라도 동기로 닫지 않는다. 다음 task로 미뤄 큐에 있는 포인터 이동·재진입을 먼저 처리한다.
    closeTimer = setTimeout(() => onCloseTimer(token), Math.max(0, closeDeadline - now));
  }

  /** 대기 중인 포인터 이동(연속 입력 포함)이 있는지. 지원하지 않는 브라우저는 false다. */
  function hasPendingInput() {
    try { return navigator.scheduling?.isInputPending?.({ includeContinuous: true }) === true; }
    catch { return false; }
  }

  /**
   * 예약한 종료 시점이 됐다. 대기 중인 포인터 입력이 있으면 INPUT_WAIT 안에서 제한된 task 간격으로 다시 확인해,
   * 재진입(open)이 먼저 처리되면 숨지 않는다. rAF 프레임 pacing에는 묶이지 않는다.
   */
  function finishClose(token) {
    if (token !== closeToken || !closing) return;
    closeTimer = 0;
    // 이탈 이벤트 뒤에 처리된 포인터 이동이 항목·패널 안(섹션 제목 제외)을 가리키면 늦게 도착한 재진입이다.
    if (active && pointer && pointer.stamp > closeStamp) {
      const under = document.elementFromPoint(pointer.x, pointer.y);
      if (under && active.entry.contains(under) && !onSectionTitle(under)) {
        cancelClose();
        return;
      }
    }
    if (hasPendingInput()) {
      const now = performance.now();
      closeWaitUntil ||= now + INPUT_WAIT;
      if (now < closeWaitUntil) {
        closeTimer = setTimeout(() => finishClose(token), INPUT_POLL);
        return;
      }
    }
    close();
  }

  function onCloseTimer(token) {
    if (token !== closeToken || !closing) return;
    closeTimer = 0;
    const now = performance.now();
    if (now < closeDeadline) {
      // 예약보다 일찍 실행됐으면 남은 시간만큼 다시 예약한다.
      closeTimer = setTimeout(() => onCloseTimer(token), closeDeadline - now);
      return;
    }
    // 지연 보정 경로는 종료 시각 무렵이면 짧은 task 한 번을 양보한다. 이미 한참 늦었으면 양보를 건너뛴다.
    if (closeGrace) {
      closeGrace = false;
      if (now - closeDeadline <= INPUT_POLL) {
        closeTimer = setTimeout(() => finishClose(token), INPUT_POLL);
        return;
      }
    }
    finishClose(token);
  }

  for (const entry of document.querySelectorAll(ENTRY)) {
    if (!sourceOf(entry)) continue;
    // pointerover는 항목 안의 자식 사이를 오갈 때도 오지만 open()이 같은 항목이면 무시한다.
    entry.addEventListener('pointerover', (event) => {
      if (event.pointerType !== 'mouse' || !hoverMedia.matches) return;
      // 섹션 제목은 항목의 자손이라 pointerleave가 오지 않는다. 여기로 옮긴 것이 진입 영역을 벗어난 것이다.
      if (event.target instanceof Element && onSectionTitle(event.target)) leave(entry, event);
      else open(entry, event.clientX, event.clientY);
    });
    entry.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse') leave(entry, event);
    });
  }

  document.addEventListener('pointermove', (event) => { pointer = event.pointerType === 'mouse' ? { x: event.clientX, y: event.clientY, stamp: event.timeStamp } : null; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer = null; });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(true); });
  window.addEventListener('scroll', () => close(true), { passive: true });
  window.addEventListener('resize', () => close(true));
  hoverMedia.addEventListener('change', () => close(true));
})();
