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
  await click("Workspace");
  await w.getByText(root, { exact: true }).waitFor();
  await btn(w, "Add folder").waitFor();
  await click("Settings");
  assert.equal(await w.getByText("Workspace folders").count(), 0);
  const toggle = w.getByRole("switch", { name: "Auto-refresh" });
  assert.equal(await toggle.getAttribute("aria-checked"), "false");
  await w.getByLabel("Refresh interval").selectOption("30");
  await toggle.click();
  await shot("settings");
  await click("Projects");
  await c.waitFor();
  for (const name of ["Open", "Run", "Commit", "Push", "Pull"])
    await btn(c, name).waitFor();
  const filter = w.getByLabel("Filter by collection");
  const edit = () => btn(w, "Collections").click();
  const field = d.getByLabel("Collection name");
  await edit();
  await field.fill("Client work");
  await press("Create");
  await c.getByTitle("Move to collection").click();
  await press("Client work");
  await press("Save");
  await filter.selectOption("-");
  await c.waitFor({ state: "hidden" });
  await filter.selectOption("=Client work");
  await c.waitFor();
  await edit();
  await field.fill("Client A");
  await press("Rename");
  assert.equal(await filter.inputValue(), "=Client A");
  await c.getByText("Client A", { exact: true }).waitFor();
  await shot("collection");
  await w.getByTitle("List", { exact: true }).click();
  await sleep(400);
  await shot("list");
  assert(
    await c
      .locator(".actions")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await w.reload();
  await click("Settings");
  assert.equal(await toggle.getAttribute("aria-checked"), "true");
  assert.equal(await w.getByLabel("Refresh interval").inputValue(), "30");
  await click("Projects");
  await c.waitFor();
  await sleep(500);
  await shot("cards");
  await c.getByText("Client A", { exact: true }).waitFor();
  await filter.selectOption("=Client A");
  await edit();
  await press("Delete");
  await press("Delete collection");
  assert.equal(await filter.inputValue(), "");
  await filter.selectOption("-");
  await c.waitFor();
  await filter.selectOption("");
  assert(fs.existsSync(path.join(project, "alpha.txt")));
  console.log(
    "PASS create, assign, filter, rename, reload, delete, preserve project",
  );
  fs.writeFileSync(path.join(project, "extra.txt"), "auto");
  await c.getByText(/3 changes/).waitFor({ timeout: 65000 });
  await click("Settings");
  await toggle.click();
  await btn(w, "Refresh now").click();
  await click("Projects");
  await c.waitFor();
  console.log(
    "PASS Workspace, list, auto-refresh interval, persistence, actual change, disable and manual refresh",
  );
  await btn(c, "Commit").click();
  await ready();
  await shot("git");
  await d.getByTitle("Diff · alpha.txt").click();
  await d.locator(".gcDiff").filter({ hasText: "first line" }).waitFor();
  await press("Back");
  await press("Stage alpha.txt");
  await press("Unstage alpha.txt");
  await press("Stage alpha.txt");
  await d.getByLabel("Commit message").fill("First");
  await press("Commit");
  await close();
  assert.equal(git(project, "ls-tree", "--name-only", "HEAD"), "alpha.txt");
  await btn(c, "Push").click();
  await press("Confirm push");
  await ready();
  assert.equal(await d.getByRole("button", { name: "Confirm push", exact: true }).count(), 0);
  await d.getByText("Commit changes", { exact: true }).waitFor();
  await close();
  assert.equal(git(remote, "log", "-1", "--format=%s"), "First");
  console.log("PASS diff, stage, unstage, selective commit and push");
  await btn(c, "Commit").click();
  await press("Select all");
  await press("Stage selected (2)");
  await d.getByLabel("Commit message").fill("Second");
  await press("Commit & Push");
  await press("Confirm commit & push");
  await close();
  assert.equal(git(remote, "log", "-1", "--format=%s"), "Second");
  await c.locator(".gcHash").click();
  await d.locator(".gcCommit").first().click();
  await d.locator(".gcDiff").waitFor();
  await close();
  await c.locator(".gcChip").click();
  await d.getByLabel("Branch name").fill("temp");
  await press("Create & switch");
  await ready();
  await d.getByLabel("Branch name").fill("topic");
  await press("Rename current");
  await press("Confirm rename");
  await ready();
  await press("Switch");
  await ready();
  await press("Delete");
  await press("Delete branch");
  await close();
  assert.equal(git(project, "branch", "--format=%(refname:short)"), "main");
  console.log("PASS multiple selection, commit & push, history, branches");
  await click("Terminal");
  await w.getByLabel("Project folder").first().selectOption(project);
  await click("Open shell");
  await w.locator(".xterm-screen").waitFor();
  await sleep(2500);
  await w.locator(".xterm-helper-textarea").focus();
  await w.keyboard.type("git clone -- ../../remote.git ../peer", { delay: 40 });
  await w.keyboard.press("Enter");
  for (
    let i = 0;
    i < 100 && !fs.existsSync(path.join(other, "package.json"));
    i++
  )
    await sleep(250);
  assert(fs.existsSync(path.join(other, "package.json")), "Terminal clone");
  await click("End session");
  assert.equal(
    git(other, "rev-parse", "HEAD"),
    git(project, "rev-parse", "HEAD"),
  );
  console.log("PASS local clone from Devroft Terminal");
  author(other);
  fs.writeFileSync(path.join(other, "peer.txt"), "peer");
  await click("Projects");
  await w.getByTitle("Refresh workspace").click();
  await btn(card("peer"), "Commit").click();
  await press("Stage peer.txt");
  await d.getByLabel("Commit message").fill("Peer");
  await press("Commit & Push");
  await press("Confirm commit & push");
  await close();
  assert.equal(git(remote, "log", "-1", "--format=%s"), "Peer");
  console.log("PASS commit and push from cloned project card");
  await btn(c, "Pull").click();
  await press("Fetch");
  await ready();
  await press("Confirm pull");
  await ready();
  assert.equal(await d.getByRole("button", { name: "Confirm pull", exact: true }).count(), 0);
  await d.getByText("Commit changes", { exact: true }).waitFor();
  await close();
  assert.equal(git(project, "log", "-1", "--format=%s"), "Peer");
  console.log("PASS fetch and fast-forward pull");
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
