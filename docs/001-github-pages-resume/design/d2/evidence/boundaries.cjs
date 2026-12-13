// Capture identical pagination fixtures from D1 and the revised prototype.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.BLUESEO_PLAYWRIGHT || "playwright");

const [base, out] = process.argv.slice(2);
assert.ok(base && out, "Pass the preview base URL and PDF output directory.");
fs.mkdirSync(out, { recursive: true });
const blocks = {
  career: "exp-commerce-live-automation-and-chatbot",
  projects: "proj-sample-policy-rag",
  second: "proj-sample-support-triage",
  profile: "profile",
};
const folders = ["career", "projects"];
const options = { preferCSSPageSize: true, printBackground: true, tagged: true };

async function start(page, { section, gap, manual }) {
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  const edited = gap !== "base";
  if (edited) {
    await page.locator("#open-editor").click();
    await page.selectOption("#print-block-select", blocks[section]);
    for (let step = 0; step < Number(gap) / 2; step++) {
      await page.locator("#space-plus").evaluate(button => button.click());
    }
    if (manual === "break") await page.locator("#page-break").check();
    await page.evaluate(() => {
      window.print = () => {};
    });
    await page.locator("#print-layout").evaluate(button => button.click());
    assert.equal(await page.locator("#print-output [data-print-block]").count(), 9);
  }
}

async function fixture(browser, scenario) {
  const { section, gap, manual } = scenario;
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    await start(page, scenario);
    const root = gap === "base" ? "#resume" : "#print-output";
    const editedMarkup = gap === "base" ? null : await page.locator(root).innerHTML();
    const heights = manual === "sweep" ? Array.from({ length: 46 }, (_, index) => 150 + index * 2) : [0];
    for (const height of heights) {
      if (editedMarkup) {
        await page.evaluate(markup => {
          document.querySelector("#print-output").innerHTML = markup;
          document.body.classList.add("is-printing");
        }, editedMarkup);
      }
      if (height) {
        await page.evaluate(({ root, section, height }) => {
          const selector = section === "career" ? ".summary" : ".summary + .print-group";
          const anchor = document.querySelector(root + " " + selector);
          let filler = anchor.querySelector("[data-boundary-fixture]");
          if (!filler) {
            filler = document.createElement("div");
            filler.setAttribute("data-boundary-fixture", "");
            anchor.append(filler);
          }
          filler.style.height = height + "mm";
        }, { root, section, height });
      }
      const file = [section, gap, manual, height].join("-") + ".pdf";
      await page.pdf({ ...options, path: path.join(out, file) });
    }
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    const jobs = folders.flatMap(section =>
      ["base", "0", "8", "24"].map(gap => ({ section, gap, manual: "sweep" })));
    for (const section of ["career", "projects", "second"]) {
      for (const gap of ["0", "8", "24"]) {
        jobs.push({ section, gap, manual: "steady" });
        jobs.push({ section, gap, manual: "break" });
      }
    }
    jobs.push({ section: "profile", gap: "base", manual: "steady" });
    let index = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (index < jobs.length) await fixture(browser, jobs[index++]);
    }));
    console.log(browser.version() + " · " + fs.readdirSync(out).filter(file => file.endsWith(".pdf")).length + " PDFs");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

