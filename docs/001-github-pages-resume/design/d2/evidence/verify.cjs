const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.BLUESEO_PLAYWRIGHT || "playwright");

const root = path.resolve(__dirname, "../preview/blueseo-resume");
const out = path.join(__dirname, "screens");
const base = process.env.BLUESEO_PREVIEW_URL || "http://127.0.0.1:4182/blueseo-resume/";
const key = "resume-print-layout:v1:/blueseo-resume/";
const exp = "exp-commerce-live-automation-and-chatbot";
const project = "proj-sample-support-triage";
const results = { viewports: [], editors: [], checks: {}, pdfBrowsers: {} };
const printOptions = { preferCSSPageSize: true, printBackground: true, tagged: true };
fs.mkdirSync(out, { recursive: true });

function closeTo(actual, target, tolerance = .1) {
  assert.ok(Math.abs(actual - target) <= tolerance, actual + " vs " + target);
}

async function load(page, route = "") {
  const response = await page.goto(new URL(route, base).href);
  assert.equal(response.status(), 200);
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.evaluate(() => [...document.fonts].some((font) => font.family.includes("Pretendard") && font.status === "loaded")));
}

async function shot(page, name, fullPage = false) {
  await page.screenshot({ path: path.join(out, name + ".png"), fullPage, animations: "disabled" });
}

async function layout(page, active) {
  const data = await page.evaluate(() => {
    const nav = [...document.querySelectorAll(".site-nav a")];
    return {
      width: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      rows: new Set(nav.map(a => Math.round(a.getBoundingClientRect().top))).size,
      count: nav.length,
      active: document.querySelector(".site-nav [aria-current]")?.textContent.trim(),
    };
  });
  assert.equal(data.active, active);
  assert.equal(data.scroll, data.width);
  assert.ok(data.rows <= 2);
  assert.equal(data.count, 3);
  return data;
}

async function editorOpen(page) {
  await page.locator("#open-editor").click();
  assert.equal(await page.evaluate(() => document.activeElement.id), "editor-title");
  assert.ok(await page.locator("#public-page").evaluate(el => el.inert));
}

async function editorFrame(page, width, file) {
  const data = await page.evaluate(() => {
    const el = selector => document.querySelector(selector);
    const box = selector => el(selector).getBoundingClientRect();
    const actions = [...document.querySelectorAll(".editor button,.editor select,.break-toggle")]
      .filter(node => node.getClientRects().length)
      .map(node => {
        const rect = node.getBoundingClientRect();
        const viewport = rect.top >= 0 && rect.bottom <= innerHeight;
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          x: Math.round(rect.x), right: Math.round(rect.right),
          hit: !viewport || node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
        };
      });
    return {
      width: innerWidth,
      dialogWidth: el(".editor").clientWidth,
      dialogScroll: el(".editor").scrollWidth,
      paperWidth: box(".sheet").width,
      contentWidthUnscaled: parseFloat(getComputedStyle(el(".sheet")).width),
      deckWidth: box(".sheet-wrap").width,
      toolsX: box(".editor-controls").x,
      toolsY: box(".editor-controls").y,
      paperX: box(".preview-region").x,
      paperY: box(".preview-region").y,
      actions,
    };
  });
  assert.equal(data.width, width);
  assert.equal(data.dialogWidth, data.dialogScroll);
  assert.ok(data.paperWidth <= data.deckWidth + .05);
  closeTo(data.contentWidthUnscaled, 182 * 96 / 25.4);
  assert.ok(data.actions.every(a => a.width >= 44 && a.height >= 44 && a.x >= 0 && a.right <= width && a.hit));
  if (width >= 1120) assert.ok(data.toolsX < data.paperX);
  else assert.ok(data.toolsY < data.paperY);
  results.editors.push(data);
  await shot(page, file);
}

async function verifyPages(browser) {
  const page = await browser.newPage();
  const routes = [
    ["home", "", "홈(이력서)"], ["projects", "projects/", "프로젝트"],
    ["project-rag", "projects/sample-policy-rag/", "프로젝트"],
    ["project-triage", "projects/sample-support-triage/", "프로젝트"],
    ["about", "about/", "자기소개서"],
  ];
  const sizes = [[360, 800], [768, 900], [1280, 900]];
  const prefixErrors = [];
  page.on("response", response => {
    const url = new URL(response.url());
    if (url.origin === new URL(base).origin && (!url.pathname.startsWith("/blueseo-resume/") || response.status() >= 400)) {
      prefixErrors.push([url.pathname, response.status()]);
    }
  });
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const [name, route, active] of routes) {
      await load(page, route);
      const row = await layout(page, active);
      results.viewports.push({ name, ...row, height });
      assert.equal(await page.locator("h1").count(), 1);
      if (name.startsWith("project-")) {
        assert.match(await page.locator("h1").innerText(), /^\(더미\) (?!\(더미\))/);
        assert.equal(await page.locator("table").count(), 1);
      }
      if (name === "about") {
        const paragraphs = await page.locator("main section p").allTextContents();
        assert.equal(paragraphs.length, 4);
        assert.ok(paragraphs.every(text => text.startsWith("(더미)")));
      }
      await shot(page, width + "-" + name, true);
    }
    await load(page);
    await editorOpen(page);
    await editorFrame(page, width, width + "-editor");
    await page.locator("#close-editor").click();
  }
  for (const width of [640, 641, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await load(page);
    const date = await page.locator(".work-heading .date").boundingBox();
    const title = await page.locator(".work-heading h3").boundingBox();
    if (width <= 640) {
      assert.ok(date.y < title.y);
      closeTo(date.x, title.x);
    } else {
      assert.ok(date.x < title.x);
      closeTo(date.width, 112);
    }
    results.checks["date-" + width] = { date, title };
    if (width === 360) {
      const homeHeight = await page.locator(".work-heading h3").boundingBox();
      assert.ok(homeHeight.y < 800);
      results.checks.mobileCareerTop = homeHeight.y;
    }
  }
  await load(page, "?contacts=mixed");
  await layout(page, "홈(이력서)");
  assert.equal(await page.locator("#contact-email a").count(), 0);
  assert.equal(await page.locator("#contact-github a").count(), 1);
  await shot(page, "360-home-mixed-contact");

  await load(page, "projects/?projects=empty");
  assert.equal(await page.locator(".project-card:visible").count(), 0);
  assert.ok(await page.locator("#empty-state").isVisible());
  await layout(page, "프로젝트");
  await shot(page, "360-projects-empty");
  await load(page, "?projects=empty");
  assert.equal(await page.locator("#featured").count(), 0);

  await page.setViewportSize({ width: 768, height: 900 });
  await load(page, "projects/?thumbnail=1");
  assert.ok(await page.locator("#thumbnail-state img").evaluate(img => img.complete && img.naturalWidth === 576));
  await layout(page, "프로젝트");
  await shot(page, "768-projects-thumbnail");
  await load(page, "projects/?projects=single");
  assert.equal(await page.locator(".project-card:visible").count(), 1);
  await shot(page, "768-projects-single");
  await load(page, "?projects=single");
  assert.equal(await page.locator("#featured .project-row").count(), 1);
  await shot(page, "768-home-single", true);

  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await load(page, "projects/?fields=all");
    await layout(page, "프로젝트");
    assert.equal(await page.locator(".project-card-fields:visible dt").count(), 3);
    assert.equal(await page.locator(".project-links:visible a").count(), 2);
    assert.ok(await page.locator("#thumbnail-state img").evaluate(img => img.complete && img.naturalWidth === 576));
    await shot(page, width + "-projects-all-fields", true);
    await load(page, "projects/sample-policy-rag/?fields=all&stress=1");
    await layout(page, "프로젝트");
    assert.equal(await page.locator(".project-metadata dt:visible").count(), 5);
    assert.equal(await page.locator(".project-links:visible a").count(), 2);
    assert.ok(await page.locator(".project-figure figcaption").isVisible());
    assert.match(await page.locator(".prose code").first().evaluate(el => getComputedStyle(el).fontFamily), /ui-monospace/);
    assert.match(await page.locator(".code-box code").evaluate(el => getComputedStyle(el).fontFamily), /ui-monospace/);
    await shot(page, width + "-project-rag-all-fields", true);
  }

  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const slug of ["sample-policy-rag", "sample-support-triage"]) {
      await load(page, "projects/" + slug + "/?stress=1");
      await layout(page, "프로젝트");
      const sizes = await page.locator(".scroll-box").evaluateAll(nodes =>
        nodes.filter(n => n.getClientRects().length).map(n => [n.clientWidth, n.scrollWidth]));
      if (width === 360) assert.ok(sizes.every(([client, scroll]) => scroll > client));
      results.checks["stress-" + width + "-" + slug] = sizes;
      if (width === 360) await shot(page, width + "-stress-" + slug, true);
    }
  }
  await load(page, "projects/");
  await page.locator(".project-card .inline-link").first().click();
  assert.equal(await page.locator(".site-nav [aria-current]").innerText(), "프로젝트");
  await page.locator(".back-link").click();
  assert.equal(await page.locator("main h1").innerText(), "프로젝트");
  assert.deepEqual(prefixErrors, []);
  results.checks.prefixRequests = "All local document, CSS, font, JS and thumbnail responses use the prefix and have no errors";
  await page.close();
}

async function printPdf(page, destination) {
  await page.pdf({ ...printOptions, path: path.join(__dirname, destination) });
}

async function verifyEditor(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await load(page);
  for (const title of ["홈(이력서)", "프로젝트", "자기소개서", "기본 PDF 다운로드", "PDF로 저장"]) {
    await page.keyboard.press("Tab");
    assert.equal((await page.evaluate(() => document.activeElement.textContent)).trim().replace(/^↓\s*/, ""), title);
    const focus = await page.evaluate(() => getComputedStyle(document.activeElement).outlineWidth);
    assert.equal(focus, "2px");
    if (title === "PDF로 저장") await shot(page, "1280-home-keyboard-focus");
  }
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "editor-title");
  assert.equal(await page.locator("#print-editor [id=resume]").count(), 0);
  assert.equal(await page.locator("#page-break").isDisabled(), true);
  assert.ok(await page.locator("#first-block-hint").isVisible());
  assert.equal(await page.locator("#space-minus").getAttribute("aria-disabled"), "true");
  await page.keyboard.press("Shift+Tab");
  assert.ok(await page.evaluate(() => document.querySelector("#print-editor").contains(document.activeElement)));
  for (let count = 0; count < 18; count++) {
    await page.keyboard.press("Tab");
    assert.ok(await page.evaluate(() => document.querySelector("#print-editor").contains(document.activeElement)));
  }
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement.id === "open-editor");
  await editorOpen(page);
  await page.selectOption("#print-block-select", exp);
  const getY = () => page.locator(".sheet .work-heading h3").evaluate(h =>
    h.getBoundingClientRect().top - document.querySelector(".sheet").getBoundingClientRect().top);
  const baselineY = await getY();
  for (let n = 0; n < 4; n++) await page.click("#space-plus");
  assert.equal(await page.locator("#margin-value").innerText(), "8mm");
  const delta = (await getY()) - baselineY;
  closeTo(delta, 8 * 96 / 25.4);
  results.checks.editorSpacingPx = delta;
  assert.equal(await page.locator("#editor-status").innerText(), "저장되지 않은 변경");
  await shot(page, "1280-editor-dirty-8mm");
  for (let n = 0; n < 9; n++) await page.locator("#space-plus").evaluate(el => el.click());
  assert.equal(await page.locator("#margin-value").innerText(), "24mm");
  assert.equal(await page.locator("#space-plus").getAttribute("aria-disabled"), "true");
  await shot(page, "1280-editor-max-24mm");
  for (let n = 0; n < 8; n++) await page.locator("#space-minus").evaluate(el => el.click());
  await page.selectOption("#print-block-select", project);
  await page.check("#page-break");
  assert.equal(await page.locator(".page-marker").count(), 1);
  await page.click("#save-layout");
  assert.match(await page.locator("#editor-status").innerText(), /^저장됨 · \d\d:\d\d$/);
  await shot(page, "1280-editor-saved-break");
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 640 });
    assert.equal(await page.locator("#print-block-select").inputValue(), project);
    assert.ok(await page.locator("#page-break").isChecked());
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.click("#close-editor");
  await page.waitForFunction(() => document.activeElement.id === "open-editor");
  await editorOpen(page);
  assert.equal(await page.locator("#print-block-select").inputValue(), project);
  await load(page, "index.html");
  await editorOpen(page);
  await page.selectOption("#print-block-select", exp);
  assert.equal(await page.locator("#margin-value").innerText(), "8mm");
  assert.match(await page.locator("#editor-status").innerText(), /^저장됨 · /);
  await page.selectOption("#print-block-select", project);
  assert.ok(await page.locator("#page-break").isChecked());
  await page.evaluate(() => { window.print = () => { window.__prints = (window.__prints || 0) + 1; }; });
  await page.click("#print-layout");
  assert.equal(await page.evaluate(() => window.__prints), 1);
  assert.equal(await page.locator("#print-output [data-print-block]").count(), 9);
  // Capture the active edited copy under print media, then simulate returning from the native dialog.
  await printPdf(page, "resume-edited.pdf");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  assert.ok(await page.locator("#print-editor").isVisible());
  assert.ok(await page.locator("#page-break").isChecked());
  await page.click("#reset-layout");
  assert.equal(await page.evaluate(key => localStorage.getItem(key), key), null);
  assert.equal(await page.locator("#page-break").isChecked(), false);
  await page.click("#close-editor");
  await load(page);
  await editorOpen(page);
  await page.selectOption("#print-block-select", exp);
  assert.equal(await page.locator("#margin-value").innerText(), "0mm");
  await page.click("#close-editor");
  await page.evaluate(key => localStorage.setItem(key, "{bad"), key);
  await load(page);
  await editorOpen(page);
  assert.equal(await page.locator("#margin-value").innerText(), "0mm");
  await page.click("#close-editor");
  await page.evaluate(({ key, exp, project }) => localStorage.setItem(key, JSON.stringify({
    version: 1, savedAt: "2026-02-30T00:00:00.000Z", blocks: {
      [exp]: { spaceBeforeMm: 3, startNewPage: false },
      [project]: { spaceBeforeMm: 8, startNewPage: true },
      missing: { spaceBeforeMm: 24, startNewPage: true },
    },
  })), { key, exp, project });
  await load(page);
  await editorOpen(page);
  await page.selectOption("#print-block-select", exp);
  assert.equal(await page.locator("#margin-value").innerText(), "0mm");
  await page.selectOption("#print-block-select", project);
  assert.equal(await page.locator("#margin-value").innerText(), "8mm");
  assert.equal(await page.locator("#editor-status").innerText(), "저장됨");
  assert.equal(await page.locator("option[value=missing]").count(), 0);
  await page.click("#close-editor");
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.blocks.profile = { spaceBeforeMm: 0, startNewPage: true };
    localStorage.setItem(key, JSON.stringify(saved));
  }, key);
  await load(page);
  await page.locator("#featured").evaluate(section => {
    const [first, second] = section.querySelectorAll(".project-row");
    const heading = first.querySelector(".section-lead-title");
    first.querySelector(".print-lead").classList.remove("site-section--rule");
    const nextLead = second.querySelector(".print-lead");
    nextLead.prepend(heading);
    nextLead.classList.add("site-section--rule");
    first.before(second);
  });
  await editorOpen(page);
  assert.ok(await page.locator("#page-break").isDisabled());
  assert.equal(await page.locator('.sheet [data-print-block="profile"]').getAttribute("data-break"), "false");
  await page.selectOption("#print-block-select", project);
  assert.ok(await page.locator("#page-break").isChecked());
  assert.equal(await page.locator("#margin-value").innerText(), "8mm");

  for (const width of [360, 768]) {
    await page.setViewportSize({ width, height: 520 });
    await load(page);
    await editorOpen(page);
    for (let n = 0; n < 14; n++) {
      await page.keyboard.press("Tab");
      const focus = await page.evaluate(() => {
        const active = document.activeElement;
        const rect = active.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return { id: active.id, inside: active.closest(".editor") !== null,
          unobscured: active.contains(hit), width: getComputedStyle(active).outlineWidth };
      });
      assert.ok(focus.inside && focus.unobscured && parseFloat(focus.width) > 0, JSON.stringify(focus));
    }
    await page.selectOption("#print-block-select", project);
    const selected = page.locator(".sheet [data-selected=true]");
    await page.locator("#view-selected").click();
    assert.ok(await selected.evaluate(el => el === document.activeElement));
    const target = await selected.boundingBox();
    assert.ok(target.y >= 60 && target.y < 520, JSON.stringify(target));
    await shot(page, width + "-editor-preview-jump");
    await page.locator("#back-to-tools").click();
    assert.equal(await page.evaluate(() => document.activeElement.id), "print-block-select");
    assert.ok(await page.locator("#selected-block-name").isVisible());
    assert.match(await page.locator("#selected-block-name").innerText(), /B2B SaaS/);
  }

  await page.setViewportSize({ width: 360, height: 680 });
  await load(page, "?storage=blocked");
  await editorOpen(page);
  await page.selectOption("#print-block-select", exp);
  await page.click("#space-plus");
  await page.click("#save-layout");
  assert.equal(await page.locator("#editor-status").getAttribute("data-error"), "true");
  assert.equal(await page.locator("#margin-value").innerText(), "2mm");
  assert.equal(await page.locator("#print-layout").isEnabled(), true);
  await shot(page, "360-editor-storage-error");
  await page.click("#reset-layout");
  assert.equal(await page.locator("#margin-value").innerText(), "0mm");
  assert.equal(await page.locator("#editor-status").getAttribute("data-error"), "true");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement.id === "open-editor");
  results.checks.editorFlow = "Keyboard trap and hit testing at 360/768/1280, focus return, 0/2/8/24, resize, site-key and ID-based restore after reorder, ignored first-block break, corrupt JSON and malformed block, blocked save and reset, print call and simulated dismissal";
  await page.close();
}

async function verifyPdf(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await load(page);
  await page.evaluate(({ key, exp }) => localStorage.setItem(key, JSON.stringify({
    version: 1, savedAt: new Date().toISOString(),
    blocks: { [exp]: { spaceBeforeMm: 24, startNewPage: true } },
  })), { key, exp });
  const text = await page.locator("#resume").evaluate(el => {
    const clone = el.cloneNode(true);
    clone.querySelectorAll("[data-screen-only]").forEach(n => n.remove());
    return clone.innerText || clone.textContent;
  });
  fs.writeFileSync(path.join(__dirname, "resume-web-text.txt"), text.trim() + "\n");
  await printPdf(page, "resume-default.pdf");
  fs.copyFileSync(path.join(__dirname, "resume-default.pdf"), path.join(root, "resume.pdf"));
  await editorOpen(page);
  await page.selectOption("#print-block-select", exp);
  assert.equal(await page.locator("#margin-value").innerText(), "24mm");
  assert.ok(await page.locator("#page-break").isChecked());
  // Enter the browser print path while the editor is open, without using its print button.
  await printPdf(page, "resume-editor-browser-print.pdf");
  await page.locator("#close-editor").click();
  // Place an experience lead right at a page boundary, then give it body content longer than a page.
  await page.locator("#resume .print-group.summary").evaluate(summary => {
    const space = document.createElement("div");
    space.style.height = "195mm";
    summary.append(space);
    const experience = document.querySelector("#resume .work-notes");
    for (let i = 1; i <= 36; i++) {
      const line = document.createElement("p");
      line.style.marginBottom = "4mm";
      line.textContent = "(더미) 긴 경력 검수 " + String(i).padStart(2, "0") + " · 긴 경력 항목이 다음 페이지에서 계속 이어지는 흐름을 확인합니다.";
      experience.append(line);
    }
  });
  await printPdf(page, "resume-long.pdf");
  await page.close();

  for (const channel of ["chrome", "msedge"]) {
    const branded = await chromium.launch({ channel });
    try {
      const brandedPage = await branded.newPage({ viewport: { width: 1280, height: 900 } });
      await load(brandedPage);
      await editorOpen(brandedPage);
      await brandedPage.selectOption("#print-block-select", exp);
      for (let n = 0; n < 4; n++) await brandedPage.click("#space-plus");
      await brandedPage.selectOption("#print-block-select", project);
      await brandedPage.check("#page-break");
      await brandedPage.evaluate(() => { window.print = () => {}; });
      await brandedPage.click("#print-layout");
      await printPdf(brandedPage, "resume-edited-" + channel + ".pdf");
      results.pdfBrowsers[channel] = branded.version();
    } finally {
      await branded.close();
    }
  }

  const noJs = await browser.newPage({ javaScriptEnabled: false, acceptDownloads: true });
  for (const route of ["", "projects/", "projects/sample-policy-rag/", "about/"]) {
    const response = await noJs.goto(new URL(route, base).href);
    assert.equal(response.status(), 200);
    assert.ok(await noJs.locator("main h1").isVisible());
  }
  await noJs.goto(base);
  assert.equal(await noJs.locator("#open-editor").isVisible(), false);
  const download = noJs.waitForEvent("download");
  await noJs.locator("a[download]").click();
  assert.equal((await download).suggestedFilename(), "resume.pdf");
  results.checks.noJs = "Public content, all menus and resume.pdf download. Editor trigger stays hidden.";
  await noJs.close();
}

(async () => {
  const browser = await chromium.launch();
  results.playwright = require(process.env.BLUESEO_PLAYWRIGHT ? path.join(process.env.BLUESEO_PLAYWRIGHT, "package.json") : "playwright/package.json").version;
  results.chromium = browser.version();
  try {
    await verifyPages(browser);
    await verifyEditor(browser);
    await verifyPdf(browser);
  } finally {
    fs.writeFileSync(path.join(__dirname, "browser-measurements.json"), JSON.stringify(results, null, 2) + "\n");
    await browser.close();
  }
  console.log("Captured " + results.viewports.length + " page frames and " + results.editors.length + " editor widths");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
