const { chromium } = require("playwright-core");
const fs = require("fs"),
  path = require("path"),
  assert = require("assert/strict"),
  { spawn } = require("child_process");
const dir = fs.mkdtempSync(
  path.join(require("os").tmpdir(), "Devroft Login QA "),
);
const exe = path.resolve(
  process.argv[2] || "src-tauri/target/release/devroft.exe",
);
const user = process.env.DEVNEST_EXPECT_LOGIN;
assert.ok(
  user && /^[a-zA-Z0-9-]+$/.test(user),
  "Supply the expected signed-in GitHub username in DEVNEST_EXPECT_LOGIN",
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const root = path.join(dir, "workspace");
fs.mkdirSync(root);
fs.writeFileSync(path.join(root, "package.json"), "{}");
async function run(i) {
  const profile = path.join(dir, "webview"),
    app = spawn(exe, ["--workspace", root], {
      windowsHide: true,
      env: {
        ...process.env,
        WEBVIEW2_USER_DATA_FOLDER: profile,
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
          "--remote-debugging-port=0 --remote-debugging-address=127.0.0.1",
      },
    });
  let browser;
  try {
    for (let k = 0; k < 100 && !browser; k++) {
      await sleep(350);
      const file = fs
        .readdirSync(dir, { recursive: true })
        .find((f) => f.endsWith("DevToolsActivePort"));
      if (file)
        try {
          const port = fs
            .readFileSync(path.join(dir, file), "utf8")
            .split("\n")[0]
            .trim();
          browser = await chromium.connectOverCDP("http://127.0.0.1:" + port, {
            timeout: 2000,
          });
        } catch {}
    }
    assert.ok(browser, "WebView did not start");
    const ctx = browser.contexts()[0];
    const w = ctx.pages()[0] || (await ctx.waitForEvent("page"));
    w.setDefaultTimeout(45000);
    const click = (s) => w.getByText(s, { exact: true }).first().click();
    const nav = (s) =>
      w
        .locator("aside button")
        .filter({ hasText: new RegExp("^" + s + "$") })
        .first()
        .click();
    if (i === 3) {
      await nav("Settings");
      await w
        .locator(".gh-account small")
        .filter({ hasText: "Disconnected" })
        .waitFor();
      await click("Connect GitHub");
      await w
        .locator(".gh-account b")
        .filter({ hasText: "@" + user })
        .waitFor();
      console.log("PASS remembered disconnect and reconnect");
    } else {
      await w
        .locator(".gh-account b")
        .filter({ hasText: "@" + user })
        .waitFor();
      await nav("GitHub");
      await w.getByText("Connected as " + user, { exact: true }).waitFor();
      await w.getByText(/^Repositories · /).waitFor();
      console.log("PASS automatic account and list on launch", i);
      if (i === 1 && process.env.DEVNEST_CLONE_PROFILE === "1") {
        const dest = path.join(dir, "clone");
        fs.mkdirSync(dest);
        await w
          .getByPlaceholder("Search or enter owner/repository")
          .fill(user + "/" + user);
        await click("Clone by name");
        require("node:child_process").execFileSync(
          "powershell.exe",
          [
            "-NoProfile",
            "-File",
            path.resolve("tests/choose-qa-folder.ps1"),
            String(app.pid),
            dest,
          ],
          { windowsHide: true, timeout: 30000 },
        );
        await w
          .getByText(/Cloned to /)
          .first()
          .waitFor({ timeout: 60000 });
        assert(fs.existsSync(path.join(dest, user, ".git", "HEAD")));
        await nav("Workspace");
        await w.getByText(path.join(dest, user), { exact: true }).waitFor();
        console.log(
          "PASS read-only profile clone through GitHub panel and workspace registration",
        );
      }
      await nav("Settings");
      await w
        .locator("main")
        .getByText("@" + user, { exact: true })
        .waitFor();
      if (i === 1) {
        await click("Switch account");
        await w.getByText("Active · @" + user, { exact: true }).waitFor();
        await click("Cancel");
        console.log("PASS switch account chooser");
        await w.getByTitle("Use light theme").click();
        await w.locator("body.light").waitFor();
      }
      if (i === 2) {
        await w.locator("body.light").waitFor();
        await w.getByTitle("Use dark theme").click();
        await click("Disconnect @" + user);
        await w.getByText("Connect GitHub", { exact: true }).waitFor();
        console.log("PASS theme persistence and disconnect");
      }
    }
    await w.getByTitle("close", { exact: true }).click();
    for (let n = 0; n < 50 && app.exitCode === null; n++) await sleep(100);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (app.exitCode === null) app.kill();
  }
}
(async () => {
  await run(1);
  await run(2);
  await run(3);
})().catch((e) => {
  console.error(e.message.slice(0, 320));
  process.exitCode = 1;
});
