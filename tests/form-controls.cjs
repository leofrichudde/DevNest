const fs = require("fs"),
  path = require("path"),
  { spawn } = require("child_process"),
  { chromium } = require("playwright-core"),
  assert = require("assert/strict");
const folder = fs.mkdtempSync(
    path.join(require("os").tmpdir(), "DevNest-layout-"),
  ),
  root = path.join(folder, "projects"),
  out = process.env.QA_DIR || folder;
fs.mkdirSync(root);
fs.writeFileSync(
  path.join(root, "package.json"),
  '{"name":"layout-test","scripts":{"dev":"node app.js"}}',
);
const app = spawn(
  path.resolve("release/DevNest-1.1.0-x64-portable.exe"),
  ["--workspace", root],
  {
    windowsHide: true,
    env: {
      ...process.env,
      DEVNEST_OFFLINE_TEST: "1",
      WEBVIEW2_USER_DATA_FOLDER: path.join(folder, "webview"),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        "--remote-debugging-port=0 --remote-debugging-address=127.0.0.1",
    },
  },
);
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function test() {
  let f;
  for (let i = 0; i < 100 && !f; i++) {
    await delay(300);
    f = fs
      .readdirSync(folder, { recursive: true })
      .find((x) => x.endsWith("DevToolsActivePort"));
  }
  const port = fs
    .readFileSync(path.join(folder, f), "utf8")
    .split("\n")[0]
    .trim();
  const browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
  const ctx = browser.contexts()[0],
    w = ctx.pages()[0] || (await ctx.waitForEvent("page"));
  w.setDefaultTimeout(10000);
  const click = (name) =>
    w.locator("aside").getByText(name, { exact: true }).first().click();
  const old = !!process.env.BEFORE;
  await click("Settings");
  await w.getByTitle("Use light theme").click();
  for (const mode of old ? ["light"] : ["light", "dark"]) {
    if (mode === "dark") await w.getByTitle("Use dark theme").click();
    for (const [page, summary] of [
      ["Settings", "Settings backup"],
      ["Workspace", "Restore workspace"],
      ["Processes", "Startup order & recovery"],
    ]) {
      await click(page);
      const title = w.getByText(summary, { exact: true });
      await title.click();
      const panel = title.locator("xpath=ancestor::section[1]");
      await panel.scrollIntoViewIfNeeded();
      await delay(250);
      const labels = panel.locator("label");
      const metrics = async () =>
        labels.evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect(),
              p = e.parentElement.getBoundingClientRect(),
              m = e.closest("main");
            return {
              text: e.innerText,
              position: getComputedStyle(e).position,
              y: r.top,
              scroll: m.scrollTop,
              inPlace:
                r.left >= p.left - 1 &&
                r.right <= p.right + 1 &&
                r.top >= p.top - 1 &&
                r.bottom <= p.bottom + 1,
            };
          }),
        );
      let a = await metrics();
      const cb = panel.getByRole("checkbox").first();
      if (!old) {
        assert(a.length);
        for (const item of a) {
          assert.equal(item.position, "static");
          assert(item.inPlace);
        }
        await cb.click();
        assert(await cb.isChecked());
        await cb.press("Space");
        assert(!(await cb.isChecked()));
        await cb.click();
        await w.mouse.move(1, 1);
      }
      await panel.screenshot({
        path: path.join(
          out,
          (old ? "before-" : "after-") + page + "-" + mode + ".png",
        ),
      });
      await w.setViewportSize({ width: 760, height: 440 });
      await delay(200);
      a = await metrics();
      await w.locator("main").evaluate((m) => {
        m.scrollTop = m.scrollTop > 40 ? 0 : 120;
      });
      await delay(300);
      const b = await metrics();
      console.log(
        mode,
        page,
        a.map((v, i) => [
          v.text,
          v.position,
          v.inPlace,
          b[i].scroll - v.scroll,
          b[i].y - v.y,
        ]),
      );
      if (!old) {
        for (let i = 0; i < a.length; i++)
          assert(Math.abs(b[i].y - a[i].y + b[i].scroll - a[i].scroll) < 2);
        await cb.uncheck();
      }
      await title.click();
      await w.setViewportSize({ width: 1120, height: 680 });
    }
  }
  await w.getByTitle("close", { exact: true }).click();
  await browser.close();
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    if (app.exitCode === null) app.kill();
  });
