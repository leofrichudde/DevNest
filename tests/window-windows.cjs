const { chromium } = require("playwright-core");
const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const folder = fs.mkdtempSync(path.join(require("os").tmpdir(), "Devroft QA "));
const root = path.join(folder, "workspace");
const project = path.join(root, "Sample"),
  remote = path.join(folder, "remote.git"),
  other = path.join(root, "peer");
fs.mkdirSync(project, { recursive: true });
const env = {
  ...process.env,
  GIT_ALLOW_PROTOCOL: "file",
  GIT_CONFIG_GLOBAL: path.join(folder, "global"),
  GIT_CONFIG_NOSYSTEM: "1",
  DEVNEST_OFFLINE_TEST: "1",
};
const git = (cwd, ...args) =>
  require("node:child_process")
    .execFileSync("git", args, {
      cwd,
      env,
      windowsHide: true,
      encoding: "utf8",
    })
    .trim();
git(folder, "init", "--bare", "-b", "main", remote);
git(project, "init", "-b", "main");
git(project, "remote", "add", "origin", remote);
function author(dir) {
  git(dir, "config", "user.name", "Test");
  git(dir, "config", "user.email", "test@example.invalid");
}
author(project);
fs.writeFileSync(path.join(project, "package.json"), "{}");
fs.writeFileSync(path.join(project, "alpha.txt"), "first line");
let page;
const app = spawn(
  process.env.DEVNEST_TEST_EXE ||
    path.resolve("src-tauri/target/release/devroft.exe"),
  ["--workspace", root],
  {
    env: {
      ...env,
      npm_config_update_notifier: "false",
      WEBVIEW2_USER_DATA_FOLDER: path.join(folder, "webview"),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        "--remote-debugging-port=0 --remote-debugging-address=127.0.0.1",
    },
    windowsHide: true,
  },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function test() {
  let file;
  for (let i = 0; i < 80; i++) {
    file = fs
      .readdirSync(folder, { recursive: true })
      .find((f) => f.endsWith("DevToolsActivePort"));
    if (file) break;
    await sleep(500);
  }
  if (!file) throw Error("WebView2 startup: " + app.exitCode);
  const port = fs
    .readFileSync(path.join(folder, file), "utf8")
    .split("\n")[0]
    .trim();
  const browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
  const ctx = browser.contexts()[0];
  const w = ctx.pages()[0] || (await ctx.waitForEvent("page"));
  w.setDefaultTimeout(35000);

  const click = (label) => w.getByText(label, { exact: true }).first().click();
  const card = (name) => w.locator(".card").filter({ hasText: name });

  page = w;
  const btn = (scope, name) => scope.getByRole("button", { name, exact: true });
  const d = w.locator("dialog"),
    c = card("Sample"),
    press = (name) => btn(d, name).click();
  const ready = async () => {
    await d.locator("fieldset:not([disabled])").waitFor();
    assert.equal(
      await d.locator("[role=alert]").count(),
      0,
      await d.innerText(),
    );
  };
  const close = async () => {
    await ready();
    await press("Close Git panel");
    await c.waitFor();
  };
  const shot = async (name) => {
    if (process.env.QA_DIR)
      await w.screenshot({
        path: path.join(process.env.QA_DIR, name + ".png"),
        scale: "css",
      });
  };

  await c.waitFor();
  const dims = () =>
    w.evaluate(() => [
      window.screenX,
      window.screenY,
      innerWidth,
      innerHeight,
      screen.availLeft,
      screen.availTop,
      screen.availWidth,
      screen.availHeight,
    ]);
  const [x, y, width, height, left, top, wide, high] = await dims();
  console.log("Startup", await dims());
  assert(
    x >= left - 2 &&
      y >= top - 2 &&
      x + width <= left + wide + 2 &&
      y + height <= top + high + 2,
  );
  await btn(w, "Maximize").click();
  await btn(w, "Restore").waitFor();
  assert.equal(await w.locator(".resizeEdge").count(), 0);
  await btn(w, "Restore").click();
  await btn(w, "Maximize").waitFor();
  await sleep(500);
  assert.equal(await w.locator(".resizeEdge").count(), 8);
  assert(Math.abs((await dims())[2] - width) < 4);
  console.log("PASS launch bounds, maximize and restore");
  for (const size of [960, 720, 680]) {
    require("node:child_process").execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-File",
        path.resolve("tests/resize.ps1"),
        String(app.pid),
        String(size),
        "500",
      ],
      { windowsHide: true, timeout: 30000 },
    );
    await sleep(600);
    console.log("Resized", await dims());
    assert((await dims())[2] <= size + 2);
    for (const name of [
      "Dashboard",
      "Projects",
      "Workspace",
      "Settings",
      "Git Center",
      "Analytics",
      "Processes",
      "Terminal",
      "Storage",
      "GitHub",
    ]) {
      await btn(w.locator("aside"), name).first().click();
      await sleep(150);
      const metrics = await w
        .locator("main")
        .evaluate((el) => [
          el.scrollWidth - el.clientWidth,
          el.querySelector("h1").innerText,
        ]);
      console.log(name, metrics);
      assert.equal(metrics[1], name);
      assert(metrics[0] <= 2);
      if (name === "Dashboard" || name === "Storage")
        assert(
          await w
            .locator(".stats")
            .evaluate((el) => el.scrollHeight <= el.clientHeight + 2),
          "Stats overlap",
        );
      if (metrics[0] > 2) await shot("overflow-" + name + size);
      if (name === "Dashboard" || name === "Projects" || name === "Settings")
        await shot(name + size);
    }
    await click("Projects");
    assert.equal(
      await w
        .locator(".cards")
        .evaluate(
          (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
        ),
      1,
    );
    await btn(c, "Commit").click();
    await ready();
    await shot("Git" + size);
    assert(await d.evaluate((el) => el.scrollWidth <= el.clientWidth + 2));
    await close();
  }
  console.log("PASS narrow layouts and Git dialog");
  await w.getByTitle("close", { exact: true }).click();
  await browser.close();
}
test()
  .then(() => process.exit(0))
  .catch(async (e) => {
    if (page)
      console.log(
        (
          await page
            .locator("body")
            .innerText()
            .catch(() => "")
        ).slice(-800),
      );
    console.error(e);
    require("child_process").spawnSync("taskkill.exe", [
      "/PID",
      String(app.pid),
      "/T",
      "/F",
    ]);
    process.exit(1);
  });
