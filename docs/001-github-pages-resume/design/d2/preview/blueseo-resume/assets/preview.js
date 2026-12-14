const find = (selector) => document.querySelector(selector);
const args = new URLSearchParams(location.search);

if (args.get("projects") === "empty") {
  const grid = find(".project-grid");
  if (grid) {
    grid.hidden = true;
    find("#empty-state").hidden = false;
  }
  find("#featured")?.remove();
}
if (args.get("projects") === "single") {
  find(".project-card + .project-card")?.remove();
  find(".project-row + .project-row")?.remove();
}
if (args.get("thumbnail") === "1") {
  const thumbnail = find("#thumbnail-state");
  if (thumbnail) {
    thumbnail.querySelector("img").src = "../assets/project-thumbnail.png";
    thumbnail.hidden = false;
  }
}
if (args.get("fields") === "all") {
  for (const field of document.querySelectorAll("[data-project-fixture]")) field.hidden = false;
  const thumbnail = find("#thumbnail-state");
  if (thumbnail) {
    thumbnail.querySelector("img").src = "../assets/project-thumbnail.png";
    thumbnail.hidden = false;
  }
}
if (args.get("stress") === "1" && find("#project-stress")) {
  find("#project-stress").hidden = false;
}
if (args.get("contacts") === "mixed" && find("#contact-email")) {
  find("#contact-email").textContent = "(더미) developer.design.fixture.exceptionally.long@example.invalid";
  const link = document.createElement("a");
  link.href = "https://github.com/jekyll/jekyll";
  link.textContent = "GitHub (링크 검수 예시)";
  find("#contact-github").replaceChildren(link);
}

const openButton = find("#open-editor");
if (openButton) {
  const publicBase = new URL("https://seoyoung-like.github.io/blueseo-resume/");
  const storageKey = "resume-print-layout:v1:" + publicBase.pathname;
  const resume = find("#resume");
  const publicPage = find("#public-page");
  const dialog = find("#print-editor");
  const sheet = find("#editor-sheet");
  const printOutput = find("#print-output");
  const select = find("#print-block-select");
  const minus = find("#space-minus");
  const plus = find("#space-plus");
  const pageBreak = find("#page-break");
  const firstHint = find("#first-block-hint");
  const selectionName = find("#selected-block-name");
  const backToTools = find("#back-to-tools");
  const status = find("#editor-status");
  const blank = { spaceBeforeMm: 0, startNewPage: false };
  let layout;
  let statusText = "";
  let statusError = false;
  let blocks = [];
  let currentId = "profile";

  function setStatus(text = "", error = false) {
    statusText = text;
    statusError = error;
    status.textContent = text;
    status.dataset.error = String(error);
  }

  function unavailable() {
    setStatus("이 브라우저에서는 저장할 수 없습니다. 편집과 인쇄는 계속할 수 있습니다.", true);
  }

  function storage() {
    if (args.get("storage") === "blocked") {
      throw new DOMException("시안용 저장소 차단 상태", "SecurityError");
    }
    return window.localStorage;
  }

  function validBlock(value) {
    return value && Number.isInteger(value.spaceBeforeMm) &&
      value.spaceBeforeMm >= 0 && value.spaceBeforeMm <= 24 &&
      value.spaceBeforeMm % 2 === 0 && typeof value.startNewPage === "boolean";
  }

  function savedLabel(timestamp) {
    const date = new Date(timestamp);
    const isIso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(timestamp);
    if (!isIso || !Number.isFinite(date.valueOf()) || date.toISOString() !== timestamp) {
      return "저장됨";
    }
    const time = new Intl.DateTimeFormat("ko-KR", {
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).format(date);
    return "저장됨 · " + time;
  }

  function restore() {
    layout = new Map();
    let raw;
    try {
      raw = storage().getItem(storageKey);
    } catch {
      unavailable();
      return;
    }
    let saved;
    try {
      saved = JSON.parse(raw);
    } catch {
      return;
    }
    if (saved?.version !== 1 || !saved.blocks ||
        typeof saved.blocks !== "object" || Array.isArray(saved.blocks)) return;

    for (const block of blocks) {
      const id = block.dataset.printBlock;
      if (validBlock(saved.blocks[id])) layout.set(id, saved.blocks[id]);
    }
    setStatus(savedLabel(saved.savedAt));
  }

  function publicLinks(container) {
    for (const link of container.querySelectorAll("a[href]")) {
      const href = link.getAttribute("href");
      if (!/^https?:|^mailto:/i.test(href)) {
        link.href = new URL(href.replace(/\/index\.html$/, "/"), publicBase).href;
      }
    }
  }

  function buildCopy() {
    const copy = resume.cloneNode(true);
    copy.removeAttribute("id");
    for (const node of copy.querySelectorAll("[data-screen-only]")) node.remove();
    for (const node of copy.querySelectorAll("[id]")) node.removeAttribute("id");
    publicLinks(copy);
    return copy;
  }

  function applyLayout() {
    for (const [index, block] of blocks.entries()) {
      const value = layout.get(block.dataset.printBlock) ?? blank;
      const start = value.startNewPage && index !== 0;
      block.style.setProperty("--pe-extra", value.spaceBeforeMm + "mm");
      block.dataset.space = String(value.spaceBeforeMm > 0);
      block.dataset.break = String(start);
      block.classList.toggle("has-page-break", start);
      block.querySelector(":scope > .page-marker")?.remove();
      if (start) {
        const marker = document.createElement("span");
        marker.className = "page-marker";
        marker.dataset.screenOnly = "";
        marker.textContent = "수동 페이지 시작";
        block.prepend(marker);
      }
    }
  }

  function updateControl() {
    const current = layout.get(currentId) ?? blank;
    find("#margin-value").value = current.spaceBeforeMm + "mm";
    minus.setAttribute("aria-disabled", String(current.spaceBeforeMm === 0));
    plus.setAttribute("aria-disabled", String(current.spaceBeforeMm === 24));
    pageBreak.checked = current.startNewPage;
    pageBreak.disabled = blocks[0].dataset.printBlock === currentId;
    firstHint.hidden = !pageBreak.disabled;
    if (pageBreak.disabled) pageBreak.setAttribute("aria-describedby", firstHint.id);
    else pageBreak.removeAttribute("aria-describedby");
    for (const block of blocks) {
      const id = block.dataset.printBlock;
      const value = layout.get(id) ?? blank;
      const option = [...select.options].find((item) => item.value === id);
      const marker = value.startNewPage && block !== blocks[0] ? " · 새 페이지" : "";
      option.textContent = block.dataset.blockLabel + " · " + value.spaceBeforeMm + "mm" + marker;
      block.dataset.selected = String(id === currentId);
    }
    selectionName.textContent = selectedBlock().dataset.blockLabel;
  }

  function selectedBlock() {
    return blocks.find((block) => block.dataset.printBlock === currentId);
  }

  function selectBlock(scroll = false) {
    currentId = select.value;
    updateControl();
    if (scroll && dialog.clientWidth >= 1120) {
      selectedBlock().scrollIntoView({ block: "nearest" });
    }
  }

  function change(patch) {
    layout.set(currentId, { ...(layout.get(currentId) ?? blank), ...patch });
    applyLayout();
    updateControl();
    setStatus("저장되지 않은 변경");
  }

  function save() {
    const savedAt = new Date().toISOString();
    try {
      storage().setItem(storageKey, JSON.stringify({
        version: 1, savedAt, blocks: Object.fromEntries(layout),
      }));
      setStatus(savedLabel(savedAt));
    } catch {
      unavailable();
    }
  }

  function reset() {
    layout.clear();
    applyLayout();
    updateControl();
    try {
      storage().removeItem(storageKey);
      setStatus();
    } catch {
      unavailable();
    }
  }

  function adjust(delta) {
    const previous = (layout.get(currentId) ?? blank).spaceBeforeMm;
    const spaceBeforeMm = Math.min(24, Math.max(0, previous + delta));
    if (spaceBeforeMm !== previous) change({ spaceBeforeMm });
  }

  function print() {
    const copy = sheet.firstElementChild.cloneNode(true);
    for (const node of copy.querySelectorAll("[data-screen-only]")) node.remove();
    printOutput.replaceChildren(copy);
    document.body.classList.add("is-printing");
    window.print();
  }

  function fitPaper() {
    const width = sheet.parentElement.clientWidth;
    if (width > 0) sheet.style.setProperty("--paper-zoom", Math.min(1, width / (210 * 96 / 25.4)));
  }

  function open() {
    sheet.replaceChildren(buildCopy());
    blocks = [...sheet.querySelectorAll("[data-print-block]")];
    select.replaceChildren(...blocks.map((block) => new Option("", block.dataset.printBlock)));
    if (!layout) restore();
    select.value = currentId;
    applyLayout();
    updateControl();
    setStatus(statusText, statusError);
    dialog.showModal();
    publicPage.inert = true;
    document.body.style.overflow = "hidden";
    dialog.scrollTop = 0;
    backToTools.hidden = true;
    fitPaper();
    find("#editor-title").focus({ preventScroll: true });
  }

  new ResizeObserver(fitPaper).observe(sheet.parentElement);
  openButton.addEventListener("click", open);
  find("#close-editor").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    publicPage.inert = false;
    document.body.style.overflow = "";
    openButton.focus();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const focusable = [...dialog.querySelectorAll("button, select, input, a[href]")]
      .filter((node) => !node.disabled && node.getClientRects().length);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && [first, find("#editor-title")].includes(document.activeElement)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  select.addEventListener("change", () => selectBlock(true));
  find("#view-selected").addEventListener("click", () => {
    const block = selectedBlock();
    backToTools.hidden = false;
    block.tabIndex = -1;
    block.focus({ preventScroll: true });
    block.scrollIntoView({ block: "center" });
  });
  backToTools.addEventListener("click", () => {
    select.scrollIntoView({ block: "center" });
    select.focus({ preventScroll: true });
    backToTools.hidden = true;
  });
  plus.addEventListener("click", () => adjust(2));
  minus.addEventListener("click", () => adjust(-2));
  pageBreak.addEventListener("change", () => change({ startNewPage: pageBreak.checked }));
  find("#save-layout").addEventListener("click", save);
  find("#reset-layout").addEventListener("click", reset);
  find("#print-layout").addEventListener("click", print);
  window.addEventListener("beforeprint", () => {
    if (!document.body.classList.contains("is-printing")) {
      resume.querySelectorAll('a[href]').forEach((node) => { node.dataset.previewHref = node.getAttribute("href"); });
      publicLinks(resume);
    }
  });
  window.addEventListener("afterprint", () => {
    document.body.classList.remove("is-printing");
    printOutput.replaceChildren();
    for (const link of resume.querySelectorAll("[data-preview-href]")) {
      link.setAttribute("href", link.dataset.previewHref);
      delete link.dataset.previewHref;
    }
  });
  openButton.hidden = false;
  find("#print-help").hidden = false;
}
