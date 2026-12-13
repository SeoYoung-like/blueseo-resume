// 인쇄 편집기 DOM 연결(T033·T035, FR-032~036·040~044·061, data-model §3~§5, D2 O-07).
// 순수 규칙(값 단계·저장본 형식·첫 블록 규칙·공개 URL)은 print-layout.js가 맡고, 이 모듈은 화면과 저장소만 다룬다.
//
// 상태 전이(data-model §5)
//   closed ─open→ open(clean|dirty) ─값 변경→ dirty ─임시저장→ clean(저장됨 · 시각) | 실패 → 저장할 수 없음
//   open ─초기화→ clean(기본, 저장본 삭제) | 삭제 실패 → 기본 + 저장할 수 없음
//   open ─인쇄 버튼→ printing(body.print-editing, #print-output) ─afterprint→ open(값·상태 유지)
//   open ─닫기/Esc→ closed(탭 메모리 유지, 포커스 → PDF로 저장). 새로고침 → 탭 메모리 소멸, 다음 열기에 저장본 적용.
// 브라우저 인쇄(Ctrl+P 등)는 편집 배치를 쓰지 않고 공개 이력서를 기본 배치로 출력한다(D2 Q-01, US4 AS5).
import {
  DEFAULT_BLOCK, step, storageKey, parseStored, serialize, effectiveLayout, toPublicUrl,
} from './print-layout.js';

const SAVE_FAILED = '이 브라우저에서는 저장할 수 없습니다. 편집과 인쇄는 계속할 수 있습니다.';
const DIRTY = '저장되지 않은 변경';
// 두 열 전환과 같은 뷰포트 조건(site.css @media (min-width: 1120px)). 스크롤바가 차지한 대화상자 폭이 아니라 뷰포트로 판단한다(fix-006 F-006).
const WIDE_QUERY = '(min-width: 1120px)';
const ID_REFS = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'for'];

const $ = (selector, root = document) => root.querySelector(selector);
const pad = (n) => String(n).padStart(2, '0');

/**
 * 저장 어댑터. window.localStorage 속성 접근 자체와 getItem·setItem·removeItem 각각이 예외(SecurityError·QuotaExceededError 등)일
 * 수 있으므로 모든 접근을 여기서 잡아 { ok, value }로 돌려준다. 실패해도 편집·인쇄는 계속한다(FR-044).
 */
const storage = {
  attempt(fn) {
    try {
      return { ok: true, value: fn(window.localStorage) };
    } catch {
      return { ok: false, value: null };
    }
  },
  read(key) { return this.attempt((s) => s.getItem(key)); },
  write(key, value) { return this.attempt((s) => s.setItem(key, value)).ok; },
  remove(key) { return this.attempt((s) => s.removeItem(key)).ok; },
};

function savedStatus(savedAt) {
  if (!savedAt) return '저장됨';
  const d = new Date(savedAt);
  return `저장됨 · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 공개 이력서의 인쇄 복사본. 원본은 그대로 두고, 화면 전용을 지우고, id와 그 참조에 접두사를 붙여 문서 안 중복을 없애며,
 * 내부 링크를 공개 주소로 바꾼다(기본 PDF와 같은 toPublicUrl).
 */
function makeCopy(resume, prefix, publicBase) {
  const copy = document.createElement('div');
  copy.className = resume.className;
  copy.append(...[...resume.cloneNode(true).childNodes]);
  copy.querySelectorAll('[data-screen-only]').forEach((node) => node.remove());
  copy.querySelectorAll('[id]').forEach((node) => { node.id = prefix + node.id; });
  for (const attr of ID_REFS) {
    copy.querySelectorAll(`[${attr}]`).forEach((node) => {
      node.setAttribute(attr, node.getAttribute(attr).split(/\s+/).filter(Boolean).map((id) => prefix + id).join(' '));
    });
  }
  copy.querySelectorAll('a[href]').forEach((link) => {
    link.setAttribute('href', toPublicUrl(link.getAttribute('href'), location.href, publicBase));
  });
  return copy;
}

/** 블록별 값을 복사본에 적용한다. 0mm에는 공간 요소를 만들지 않는다(.pe-space가 없으면 ::before 없음, D2 D-12). */
function applyLayout(copy, ids, blocks, { markers }) {
  const byId = new Map(effectiveLayout(ids, blocks).map((v) => [v.id, v]));
  copy.querySelectorAll('[data-print-block]').forEach((block) => {
    const value = byId.get(block.dataset.printBlock);
    if (value.spaceBeforeMm > 0) block.style.setProperty('--pe-extra', `${value.spaceBeforeMm}mm`);
    else block.style.removeProperty('--pe-extra');
    block.classList.toggle('pe-space', value.spaceBeforeMm > 0);
    block.classList.toggle('pe-break', value.startNewPage);
    $(':scope > .page-marker', block)?.remove();
    if (markers && value.startNewPage) {
      const marker = document.createElement('span');
      marker.className = 'page-marker';
      marker.dataset.screenOnly = '';
      marker.setAttribute('aria-hidden', 'true');
      marker.textContent = '수동 페이지 시작';
      block.prepend(marker);
    }
  });
}

function init() {
  const openButton = $('#open-editor');
  const dialog = $('#print-editor');
  const resume = $('main#resume');
  if (!openButton || !dialog || !resume || typeof dialog.showModal !== 'function') return;

  const publicBase = document.body.dataset.publicBase;
  const key = storageKey(dialog.dataset.baseurl);
  const publicPage = $('#public-page');
  const ui = {
    title: $('#editor-title'),
    sheet: $('#editor-sheet'),
    output: $('#print-output'),
    select: $('#print-block-select'),
    name: $('#selected-block-name'),
    margin: $('#margin-value'),
    minus: $('#space-minus'),
    plus: $('#space-plus'),
    pageBreak: $('#page-break'),
    firstHint: $('#first-block-hint'),
    viewSelected: $('#view-selected'),
    backToTools: $('#back-to-tools'),
    status: $('#editor-status'),
  };

  // 탭 메모리: 처음 열 때 저장본에서 채우고, 닫았다 열어도 유지한다(새로고침 시 소멸).
  const state = { blocks: null, current: null, status: '', error: false };
  let ids = [];
  let copy = null;

  const setStatus = (text = '', error = false) => {
    state.status = text;
    state.error = error;
    ui.status.textContent = text;
    ui.status.dataset.error = String(error);
  };

  // closed → open(첫 열기): 저장본 적용. 읽기 실패는 기본 배치 + 저장할 수 없음, 손상은 기본 배치 + 상태 없음.
  function restore() {
    const read = storage.read(key);
    if (!read.ok) {
      state.blocks = {};
      setStatus(SAVE_FAILED, true);
      return;
    }
    const parsed = parseStored(read.value, ids);
    state.blocks = parsed.blocks;
    setStatus(parsed.state === 'restored' ? savedStatus(parsed.savedAt) : '');
  }

  const valueOf = (id) => state.blocks[id] ?? DEFAULT_BLOCK;
  const blockEl = (id) => ui.sheet.querySelector(`[data-print-block="${CSS.escape(id)}"]`);

  function render() {
    applyLayout(copy, ids, state.blocks, { markers: true });
    const current = valueOf(state.current);
    const first = state.current === ids[0];
    ui.margin.value = `${current.spaceBeforeMm}mm`;
    ui.minus.setAttribute('aria-disabled', String(current.spaceBeforeMm === step(current.spaceBeforeMm, -1)));
    ui.plus.setAttribute('aria-disabled', String(current.spaceBeforeMm === step(current.spaceBeforeMm, +1)));
    ui.pageBreak.checked = current.startNewPage;
    ui.pageBreak.disabled = first;
    ui.firstHint.hidden = !first;
    if (first) ui.pageBreak.setAttribute('aria-describedby', ui.firstHint.id);
    else ui.pageBreak.removeAttribute('aria-describedby');
    for (const option of ui.select.options) {
      const value = valueOf(option.value);
      const label = blockEl(option.value).dataset.blockLabel;
      const brk = value.startNewPage && option.value !== ids[0] ? ' · 새 페이지' : '';
      option.textContent = `${label} · ${value.spaceBeforeMm}mm${brk}`;
    }
    copy.querySelectorAll('[data-print-block]').forEach((b) => { b.dataset.selected = String(b.dataset.printBlock === state.current); });
    ui.name.textContent = blockEl(state.current).dataset.blockLabel;
  }

  // open: 값 변경 → dirty
  function change(patch) {
    state.blocks = { ...state.blocks, [state.current]: { ...valueOf(state.current), ...patch } };
    render();
    setStatus(DIRTY);
  }

  function adjust(direction) {
    const before = valueOf(state.current).spaceBeforeMm;
    const after = step(before, direction);
    if (after !== before) change({ spaceBeforeMm: after });
  }

  // open: 임시저장 → clean(저장됨 · 시각) | 실패 → 값 유지 + 저장할 수 없음
  function save() {
    const now = new Date();
    if (storage.write(key, serialize(state.blocks, ids, now))) setStatus(savedStatus(now.toISOString()));
    else setStatus(SAVE_FAILED, true);
  }

  // open: 초기화 → 기본 배치(항상) + 저장본 삭제 | 삭제 실패 → 저장할 수 없음
  function reset() {
    state.blocks = {};
    render();
    if (storage.remove(key)) setStatus('');
    else setStatus(SAVE_FAILED, true);
  }

  function fitPaper() {
    const width = ui.sheet.parentElement.clientWidth;
    const paper = ui.sheet.offsetWidth; // 확대 전 종이 폭(210mm)
    if (width > 0 && paper > 0) ui.sheet.style.setProperty('--paper-zoom', String(Math.min(1, width / paper)));
  }

  function open() {
    copy = makeCopy(resume, 'pe-', publicBase);
    copy.querySelectorAll('a[href]').forEach((link) => { link.tabIndex = -1; }); // 미리보기 링크는 도구 사이 Tab 순서에서 뺀다
    ui.sheet.replaceChildren(copy);
    ids = [...copy.querySelectorAll('[data-print-block]')].map((b) => b.dataset.printBlock);
    if (state.blocks === null) restore();
    if (!ids.includes(state.current)) state.current = ids[0];
    ui.select.replaceChildren(...ids.map((id) => new Option('', id)));
    ui.select.value = state.current;
    render();
    setStatus(state.status, state.error);
    ui.backToTools.hidden = true;
    dialog.showModal();
    if (publicPage) publicPage.inert = true;
    document.documentElement.classList.add('editor-open');
    dialog.scrollTop = 0;
    fitPaper();
    ui.title.focus({ preventScroll: true });
  }

  // open → printing: 편집 값을 적용한 새 복사본만 출력 대상으로 두고 인쇄 대화상자를 연다. afterprint까지 유지.
  function print() {
    const output = makeCopy(resume, 'pe-print-', publicBase);
    applyLayout(output, ids, state.blocks, { markers: false });
    ui.output.replaceChildren(output);
    document.body.classList.add('print-editing');
    window.print();
  }

  // 대화상자 안에서 Tab 순환(모달 바깥과 브라우저 UI로 나가지 않게)
  function trapTab(event) {
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll('button, select, input, a[href], [tabindex]')]
      .filter((node) => node.tabIndex >= 0 && !node.disabled && node.getClientRects().length > 0);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable.at(-1);
    const current = document.activeElement;
    if (!focusable.includes(current)) {
      // 제목·미리보기의 선택 묶음(tabindex=-1)에서는 브라우저가 대화상자 밖으로 보낼 수 있다: 문서 순서상 다음/이전 도구로, 끝이면 순환
      event.preventDefault();
      const after = (node) => Boolean(current.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
      const target = event.shiftKey ? (focusable.findLast((n) => !after(n)) ?? last) : (focusable.find(after) ?? first);
      target.focus();
    } else if (event.shiftKey && current === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // 브라우저 인쇄로 공개 이력서를 출력할 때도 링크는 공개 주소(편집 배치는 적용하지 않음).
  const restoreLinks = [];
  window.addEventListener('beforeprint', () => {
    if (document.body.classList.contains('print-editing') || restoreLinks.length > 0) return; // beforeprint가 두 번 와도 원래 주소를 한 번만 기억
    resume.querySelectorAll('a[href]').forEach((link) => {
      const href = link.getAttribute('href');
      restoreLinks.push([link, href]);
      link.setAttribute('href', toPublicUrl(href, location.href, publicBase));
    });
  });
  window.addEventListener('afterprint', () => {
    document.body.classList.remove('print-editing');
    ui.output.replaceChildren();
    for (const [link, href] of restoreLinks.splice(0)) link.setAttribute('href', href);
  });

  openButton.addEventListener('click', open);
  $('#close-editor').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (publicPage) publicPage.inert = false;
    document.documentElement.classList.remove('editor-open');
    openButton.focus();
  });
  dialog.addEventListener('keydown', trapTab);
  ui.select.addEventListener('change', () => {
    state.current = ui.select.value;
    render();
    if (window.matchMedia(WIDE_QUERY).matches) blockEl(state.current).scrollIntoView({ block: 'nearest' });
  });
  ui.minus.addEventListener('click', () => adjust(-1));
  ui.plus.addEventListener('click', () => adjust(+1));
  ui.pageBreak.addEventListener('change', () => change({ startNewPage: ui.pageBreak.checked }));
  ui.viewSelected.addEventListener('click', () => {
    const block = blockEl(state.current);
    ui.backToTools.hidden = false;
    block.tabIndex = -1;
    block.focus({ preventScroll: true });
    block.scrollIntoView({ block: 'center' });
  });
  ui.backToTools.addEventListener('click', () => {
    ui.select.scrollIntoView({ block: 'center' });
    ui.select.focus({ preventScroll: true });
    ui.backToTools.hidden = true;
  });
  $('#save-layout').addEventListener('click', save);
  $('#reset-layout').addEventListener('click', reset);
  $('#print-layout').addEventListener('click', print);
  new ResizeObserver(fitPaper).observe(ui.sheet.parentElement);

  openButton.hidden = false;
  const help = $('#print-help');
  if (help) help.hidden = false;
}

init();
