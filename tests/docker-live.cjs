// Run against the selected Docker context with a local Alpine image.
const { chromium } = require("playwright-core");
const { spawn, execFileSync } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const folder = fs.mkdtempSync(
  path.join(require("node:os").tmpdir(), "DevroftDocker-"),
);
const root = path.join(folder, "empty");
fs.mkdirSync(root);
const label = "devroft-qa-" + randomUUID().slice(0, 12);
const marker = "Started-" + label;
const image = process.env.DEVNEST_DOCKER_IMAGE || "alpine:latest";
function docker(...args) {
  return execFileSync("docker.exe", args, {
    windowsHide: true,
    encoding: "utf8",
    timeout: 45000,
  }).trim();
}
let id, app, browser;
async function test() {
  assert.equal(
    process.env.DEVNEST_REAL_DOCKER,
    "1",
    "Set DEVNEST_REAL_DOCKER=1 to test the selected Docker context",
  );
  console.log(
    "Engine",
    docker("version", "--format", "{{.Server.Version}} {{.Server.Os}}"),
  );
  id = docker(
    "create",
    "--pull=never",
    "--network=none",
    "--name",
    label,
    image,
    "/bin/sh",
    "-c",
    "trap 'exit 0' TERM; echo " + marker + "; while true; do sleep 1; done",
  );
  assert.match(id, /^[0-9a-f]{64}$/);
  const state = () =>
    JSON.parse(docker("inspect", "--format", "{{json .State}}", id));
  assert.equal(state().Status, "created");
  console.log("PASS created", label);
  app = spawn(
    path.resolve("release/Devroft-1.2.0-x64-portable.exe"),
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
  let file;
  for (let i = 0; i < 100 && !file; i++) {
    await sleep(350);
    file = fs
      .readdirSync(folder, { recursive: true })
      .find((f) => f.endsWith("DevToolsActivePort"));
  }
  if (!file) throw Error("WebView2 startup failed");
  const port = fs
    .readFileSync(path.join(folder, file), "utf8")
    .split("\n")[0]
    .trim();
  browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
  const ctx = browser.contexts()[0],
    w = ctx.pages()[0] || (await ctx.waitForEvent("page"));
  w.setDefaultTimeout(30000);
  await w.locator("aside").getByText("Processes", { exact: true }).click();
  await w.getByText("Docker", { exact: true }).click();
  const row = w.locator(".entry").filter({ hasText: label });
  const btn = (n) => row.getByRole("button", { name: n, exact: true });
  await btn("start").waitFor();
  const action = async (op, cancel = false) => {
    await btn(op).click();
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-File",
        path.resolve("tests/confirm.ps1"),
        String(app.pid),
        cancel ? "cancel" : "ok",
        "Manage Docker container?",
      ],
      { windowsHide: true, timeout: 25000 },
    );
    await w
      .locator(".bench button:disabled")
      .first()
      .waitFor({ state: "hidden", timeout: 40000 });
    await sleep(300);
  };
  await action("start", true);
  assert.equal(state().Status, "created");
  console.log("PASS cancel");
  await action("start");
  await btn("stop").waitFor();
  const first = state();
  assert(first.Running);
  console.log("PASS start", first.StartedAt);
  await btn("logs").click();
  await w.locator("pre").filter({ hasText: marker }).waitFor();
  console.log("PASS live log");
  await action("restart");
  const next = state();
  assert(next.Running);
  assert.notEqual(next.StartedAt, first.StartedAt);
  assert.equal(docker("logs", id).split(marker).length, 3);
  console.log("PASS restart", next.StartedAt);
  await action("stop");
  await btn("start").waitFor();
  assert.equal(state().Status, "exited");
  console.log("PASS stop");
  await w.getByText("Refresh containers", { exact: true }).click();
  await row.getByText(/Exited/).waitFor();
  console.log("PASS refresh");
  await w.getByTitle("close", { exact: true }).click();
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (id && /^[0-9a-f]{64}$/.test(id)) {
      docker("rm", "-f", id);
      console.log("PASS removed only the QA container");
    }
    if (browser) await browser.close().catch(() => {});
    if (app && app.exitCode === null) app.kill();
  });
