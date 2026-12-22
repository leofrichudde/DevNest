const { chromium } = require("playwright-core");
const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const folder = fs.mkdtempSync(path.join(require("os").tmpdir(), "DevNest QA "));
const root = path.join(folder, "workspace");
function fixture(name, scripts, js) {
  const d = path.join(root, name);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(
    path.join(d, "package.json"),
    JSON.stringify({ name: "sample", private: true, scripts }),
  );
  fs.writeFileSync(path.join(d, "task.cjs"), js);
}
const server =
  "const fs=require('fs');const s=require('http').createServer((req,res)=>res.end('READY'));s.listen(0,'127.0.0.1',()=>{fs.writeFileSync('port',String(s.address().port));console.log('SERVER_READY')})";
fixture(
  "Dev Project",
  { dev: "node task.cjs", start: "node missing.cjs" },
  server,
);
fixture(
  "Start Only",
  {
    dev: "  ",
    start: "node task.cjs",
    prestart: 'node -e "console.log(12345)"',
    poststart: 'node -e "console.log(67890)"',
  },
  "console.log('START_OK');console.error('STDERR_OK')",
);
fixture(
  "Bad Exit",
  { dev: "node task.cjs" },
  "console.error('EXPECTED_ERROR');process.exit(7)",
);
fixture("No Script", { test: "node task.cjs" }, "");
fixture("Other Project", { start: "node task.cjs" }, server);
fixture("Changed", { dev: "node task.cjs" }, "");
const gitDir = path.join(root, "No Script");
require("child_process").execFileSync("git", ["init", "-b", "main"], {
  cwd: gitDir,
  windowsHide: true,
});
const serverPort = (n) => +fs.readFileSync(path.join(root, n, "port"), "utf8");
async function closed(p) {
  for (let i = 0; i < 30; i++) {
    try {
      await fetch("http://127.0.0.1:" + p);
    } catch {
      return;
    }
    await sleep(200);
  }
  throw Error("Still running: " + p);
}
const app = spawn(
  path.resolve("src-tauri/target/release/devnest.exe"),
  ["--workspace", root],
  {
    env: {
      ...process.env,
      ...(process.env.DEVNEST_GITHUB_READ_TEST === "1"
        ? {}
        : { DEVNEST_OFFLINE_TEST: "1" }),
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
  w.setDefaultTimeout(15000);

  const click = (label) => w.getByText(label, { exact: true }).first().click();
  const card = (name) => w.locator(".card").filter({ hasText: name });
  const start = async (name, choice = "ok") => {
    await card(name).getByRole("button", { name: "Run", exact: true }).click();
    require("child_process").execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-File",
        path.resolve("tests/confirm.ps1"),
        String(app.pid),
        choice,
      ],
      { windowsHide: true, timeout: 25000 },
    );
  };
  const logs = async (text) => {
    await click("Terminal");
    await w.locator("pre").filter({ hasText: text }).first().waitFor();
    await click("Projects");
  };
  const live = async (name) => {
    await start(name);
    await card(name).getByText("Stop").waitFor();
    const file = path.join(root, name, "port");
    for (let i = 0; i < 260 && !fs.existsSync(file); i++) await sleep(150);
    if (!fs.existsSync(file)) {
      await click("Terminal");
      console.log(await w.locator("pre").allTextContents());
    }
    const p = serverPort(name);
    assert.equal(await (await fetch("http://127.0.0.1:" + p)).text(), "READY");
    return p;
  };
  w.on("pageerror", (e) => console.error(e.message));
  fs.mkdirSync("docs", { recursive: true });
  await click("Settings");
  await w.getByText(/Version 1.0.0.*Leofric Hudde/).waitFor();
  await click("Use light theme");
  await click("Preview sample dashboard");
  await w.locator(".heat").waitFor();
  await sleep(600);
  await w.screenshot({ path: "docs/light.png", scale: "css" });
  await click("Settings");
  await click("Use dark theme");
  await click("Dashboard");
  await sleep(600);
  await w.screenshot({ path: "docs/dashboard.png", scale: "css" });
  await click("Demo · Exit");
  console.log("PASS themes and branding");
  await w.keyboard.press("Control+k");
  await w
    .getByPlaceholder("Search projects and actions")
    .fill("Inspect Start Only");
  await w.keyboard.press("Enter");
  await w.getByText("Environment checker").waitFor();
  await w
    .locator(".inspect")
    .filter({ hasText: /Available|Unavailable/ })
    .waitFor();
  await w.keyboard.press("Escape");
  console.log("PASS palette and environment");
  await click("Git Center");
  await w.locator("button.gitline").filter({ hasText: "No Script" }).click();
  await w
    .locator("dialog")
    .getByRole("button", { name: "Stage package.json", exact: true })
    .waitFor();
  await w.keyboard.press("Escape");
  console.log("PASS Git repository table and status");
  await click("Analytics");
  await w.getByText("Activity by project").waitFor();
  const pick = async (name, i = 0) =>
    w.getByLabel("Project folder").nth(i).selectOption(path.join(root, name));
  const confirm = (title, choice = "ok") =>
    require("node:child_process").execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-File",
        path.resolve("tests/confirm.ps1"),
        String(app.pid),
        choice,
        title,
      ],
      { windowsHide: true, timeout: 25000 },
    );
  const temp = path.join(root, "No Script", "dist");
  fs.mkdirSync(temp);
  fs.writeFileSync(path.join(temp, "temporary.txt"), "temporary");
  await click("Storage");
  await pick("No Script");
  await click("Recycle");
  confirm("Move to Recycle Bin?", "cancel");
  await sleep(500);
  assert.ok(fs.existsSync(temp));
  await click("Recycle");
  confirm("Move to Recycle Bin?");
  for (let i = 0; i < 80 && fs.existsSync(temp); i++) await sleep(200);
  assert.ok(!fs.existsSync(temp), "Test folder was not recycled");
  console.log("PASS analytics, cancellation and recycling of temporary output");
  await click("Terminal");
  await pick("No Script");
  await click("Open shell");
  await w.locator(".xterm-screen").waitFor();
  await sleep(2500);
  await w.locator(".xterm-helper-textarea").focus();
  await w.keyboard.type("Set-Content -Path devnest-qa.txt -Value OK", {
    delay: 25,
  });
  await w.keyboard.press("Enter");
  const shellFile = path.join(root, "No Script", "devnest-qa.txt");
  for (let i = 0; i < 60 && !fs.existsSync(shellFile); i++) await sleep(200);
  assert.ok(fs.existsSync(shellFile), "PowerShell command not received");
  await click("End session");
  console.log("PASS interactive shell");
  await click("Processes");
  await pick("No Script");
  await click("+ Add service");
  await pick("Bad Exit", 1);
  for (const [index, name] of ["No Script", "Bad Exit"].entries())
    await w
      .getByLabel("Service command")
      .nth(index)
      .fill(
        "Add-Content -Path profile-qa.txt -Value OK; Start-Sleep -Seconds 90",
      );
  await click("Save");
  await click("Run profile");
  confirm("Run trusted services?");
  for (const name of ["No Script", "Bad Exit"]) {
    const file = path.join(root, name, "profile-qa.txt");
    for (let i = 0; i < 60 && !fs.existsSync(file); i++) await sleep(200);
    assert.ok(fs.existsSync(file), "Service did not start: " + name);
  }
  await click("Restart profile");
  confirm("Run trusted services?");
  for (const name of ["No Script", "Bad Exit"]) {
    const file = path.join(root, name, "profile-qa.txt");
    for (
      let i = 0;
      i < 100 && fs.readFileSync(file, "utf8").match(/OK/g)?.length !== 2;
      i++
    )
      await sleep(200);
    assert.equal(fs.readFileSync(file, "utf8").match(/OK/g)?.length, 2);
  }
  await click("Stop profile");
  await w
    .getByRole("button", { name: "Restart profile" })
    .and(w.locator("button:disabled"))
    .waitFor();
  console.log("PASS multi-service start, restart and stop");
  await click("GitHub");
  if (process.env.DEVNEST_GITHUB_READ_TEST === "1") {
    await w
      .locator(".gh-account b")
      .filter({ hasText: /^@/ })
      .waitFor({ timeout: 45000 });
    await w.getByText(/Repositories ·/).waitFor({ timeout: 60000 });
    await w.getByText(/^Connected as /).waitFor({ timeout: 45000 });
    console.log("PASS authenticated GitHub repository list");
  } else {
    await w.getByText("Sign in with browser", { exact: true }).waitFor();
    console.log("PASS GitHub panel, no live account access");
  }
  await click("Projects");
  await card("No Script").waitFor();
  assert.ok(await card("No Script").getByText("Run").isDisabled());
  console.log("PASS missing script disabled");
  await start("Dev Project", "cancel");
  await sleep(1000);
  assert.ok(!fs.existsSync(path.join(root, "Dev Project", "port")));
  console.log("PASS cancel");
  const p = await live("Dev Project");
  console.log("PASS dev takes priority and serves HTTP");
  await start("Start Only");
  await logs("Process exited with code 0");
  await logs("STDERR_OK");
  await logs("START_OK");
  await logs("12345");
  await logs("67890");
  console.log("PASS start fallback, hooks, stdout, stderr, exit 0");
  await start("Bad Exit");
  await logs("EXPECTED_ERROR");
  await logs("Process exited with code 7");
  console.log("PASS nonzero exit");
  const q = await live("Other Project");
  await card("Dev Project").getByText("Stop").click();
  await card("Dev Project").getByText("Run").waitFor();
  await closed(p);
  assert.equal(await (await fetch("http://127.0.0.1:" + q)).text(), "READY");
  console.log("PASS independent concurrent jobs and stop");
  fs.unlinkSync(path.join(root, "Dev Project", "port"));
  const r = await live("Dev Project");
  console.log("PASS restart");
  fs.writeFileSync(path.join(root, "Changed", "package.json"), "{}");
  await start("Changed");
  await w.getByText("Project changed. Refresh first.").waitFor();
  console.log("PASS changed script rejected");
  await w.getByTitle("close", { exact: true }).click();
  await closed(q);
  await closed(r);
  console.log("PASS close releases both ports");
  await browser.close();
}
test()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    require("child_process").spawnSync("taskkill.exe", [
      "/PID",
      String(app.pid),
      "/T",
      "/F",
    ]);
    process.exit(1);
  });
