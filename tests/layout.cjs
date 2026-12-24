const { chromium } = require("playwright-core");
const fs = require("node:fs"),
  path = require("node:path");
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage();
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      const f = path.resolve(
        "dist",
        "." + (u.pathname === "/" ? "/index.html" : u.pathname),
      );
      if (
        u.hostname !== "layout.invalid" ||
        !f.startsWith(path.resolve("dist") + path.sep) ||
        !fs.existsSync(f)
      )
        return r.abort();
      return r.fulfill({ path: f });
    });
    page.on("pageerror", (e) => console.log(e.message));
    await page.addInitScript(() => {
      localStorage.setItem("newVersion", "1.2.0");
      const names = [
        "storefront-web",
        "payment-api",
        "portfolio",
        "long-project-name-for-layout-checks-and-truncation",
      ];
      const projects = names.map((name, i) => ({
        name,
        tech: ["React", "Python", "Next.js", "Rust"][i],
        sub: "TypeScript",
        dir: "C:/Samples/" + name,
        branch: i === 3 ? "feature/a-very-long-branch-name" : "main",
        hash: "7d32bc1",
        script: "dev",
        changes: 123,
        remote: true,
        dates: [],
        size: 300000,
      }));
      const data = {
        projects,
        roots: ["C:/Samples"],
        stars: [projects[0].dir],
        recent: projects.map((p) => p.dir),
      };
      window.__TAURI_INTERNALS__ = {
        metadata: {
          currentWindow: { label: "main" },
          currentWebview: { label: "main" },
        },
        transformCallback: () => 1,
        invoke: async (cmd, args) => {
          if (cmd.endsWith("|inner_size"))
            return { width: innerWidth, height: innerHeight };
          if (cmd.endsWith("|outer_position")) return { x: 20, y: 40 };
          if (cmd.endsWith("|set_size")) window.lastSize = args.value.size;
          if (cmd.endsWith("|set_position"))
            window.lastPosition = args.value.position;
          if (cmd === "action") return data;
          if (cmd === "github")
            return args.op === "identity"
              ? "sample-user"
              : { login: "sample-user", repos: [], local: {} };
          if (cmd === "git_center")
            return {
              files: [],
              branch: "main",
              branches: ["main"],
              head: "",
              identified: true,
            };
          return false;
        },
      };
    });
    await page.goto("https://layout.invalid/");
    await page.locator(".card").first().waitFor({ timeout: 10000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => !localStorage.getItem("newVersion"), null, {
      timeout: 10000,
    });
    console.log("PASS upgrade clears stale version notice");
    let failures = 0;
    await page.setViewportSize({ width: 1200, height: 750 });
    for (const [x, y, u, v, expectedW, expectedH] of [
      [1190, 740, 1090, 650, 1100, 660],
      [10, 740, 135, 690, 1075, 700],
      [1190, 740, 300, 200, 680, 440],
    ]) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(u, v, { steps: 5 });
      await page.mouse.up();
      await page.waitForFunction(
        ([w, h]) =>
          window.lastSize?.width === w && window.lastSize?.height === h,
        [expectedW, expectedH],
        { timeout: 6000 },
      );
      if (x === 10)
        await page.waitForFunction(
          () => window.lastPosition?.x === 145,
          undefined,
          { timeout: 4000 },
        );
    }
    console.log("PASS lower corners, anchored right edge and minimum size");

    for (const mode of ["dark", "light"]) {
      if (mode === "light") await page.locator(".theme-toggle").click();
      for (const width of [680, 840, 980, 981, 1120, 1121, 1368, 1920]) {
        await page.setViewportSize({ width, height: width < 1000 ? 510 : 850 });
        const balanced = await page.locator("header .brand").evaluate((brand) => {
          const icon = brand.querySelector("img");
          const size = parseFloat(getComputedStyle(brand).fontSize);
          const height = icon?.getBoundingClientRect().height || 0;
          return (
            brand.textContent.trim() === "Devroft" &&
            icon?.naturalWidth > 0 &&
            size >= 17 &&
            Math.abs(height - size) <= 2 &&
            height <= 20 &&
            brand.getBoundingClientRect().right <=
              document.querySelector(".railToggle").getBoundingClientRect().left + 1
          );
        });
        if (!balanced) throw Error("Title bar layout at " + width + " in " + mode);
        for (const name of [
          "Dashboard",
          "Projects",
          "Workspace",
          "Favorites",
          "Recent",
          "Settings",
          "Git Center",
          "Storage",
          "Analytics",
          "Terminal",
          "Processes",
          "GitHub",
        ]) {
          await page
            .locator("aside")
            .getByRole("button", { name, exact: true })
            .first()
            .click();
          const summary = {
            Settings: "Settings backup",
            Workspace: "Restore workspace",
            Processes: "Startup order & recovery",
          }[name];
          if (summary) {
            const title = page.getByText(summary, { exact: true });
            await title.click();
            const check = page.locator("main .formChoice input").first();
            await check.check();
            const issues = await page
              .locator("main .bench label")
              .evaluateAll((nodes) =>
                nodes
                  .filter((e) => {
                    const r = e.getBoundingClientRect(),
                      p = e.parentElement.getBoundingClientRect();
                    return (
                      getComputedStyle(e).position !== "static" ||
                      r.top < p.top - 1 ||
                      r.bottom > p.bottom + 1 ||
                      r.left < p.left - 1 ||
                      r.right > p.right + 1 ||
                      [...e.parentElement.children].some((child) => {
                        if (child === e) return false;
                        const b = child.getBoundingClientRect();
                        return (
                          Math.min(r.right, b.right) >
                            Math.max(r.left, b.left) + 1 &&
                          Math.min(r.bottom, b.bottom) >
                            Math.max(r.top, b.top) + 1
                        );
                      })
                    );
                  })
                  .map((x) => x.innerText),
              );
            if (issues.length)
              throw Error(
                "Detached labels in " + name + " " + width + " " + issues,
              );
            if (process.env.QA_DIR && width === 680)
              await title.locator("xpath=ancestor::section[1]").screenshot({
                path: path.join(
                  process.env.QA_DIR,
                  name + "-680-" + mode + ".png",
                ),
              });
            await check.uncheck();
            await title.click();
          }
          if (name === "Processes") {
            const panel = page.locator("main .bench").first();
            await panel.getByText("Commands", { exact: true }).click();
            await page.mouse.move(2, 2);
            await page.waitForTimeout(180);
            const visible = await panel.evaluate((el) => {
              const bg = (pressed) =>
                getComputedStyle(
                  el.querySelector('button[aria-pressed="' + pressed + '"]'),
                ).backgroundColor;
              return bg("true") !== bg("false");
            });
            if (!visible || (await page.locator("main .empty").count()))
              throw Error("Process tab or empty state " + mode + " " + width);
            await panel.getByText("Launcher", { exact: true }).click();
          }
          const issues = await page.evaluate(() =>
            Array.from(
              document.querySelectorAll(
                "main,.actions,.stats,.toolbar,.title,.card,.top,.status,.panel,.hub .row,.gitline,aside,button:not(.gcChip,.moveProject),h1",
              ),
            )
              .filter(
                (e) =>
                  e.scrollWidth > e.clientWidth + 2 ||
                  (e.matches(".stats,.title,.actions") &&
                    e.scrollHeight > e.clientHeight + 2),
              )
              .map((e) => [
                e.className,
                e.scrollWidth - e.clientWidth,
                e.scrollHeight - e.clientHeight,
              ]),
          );
          if (issues.length) {
            failures++;
            console.log(width, name, JSON.stringify(issues));
          }
          if (
            mode === "dark" &&
            process.env.QA_DIR &&
            [680, 1368].includes(width) &&
            ["Dashboard", "Projects", "Settings"].includes(name)
          ) {
            await page.waitForTimeout(250);
            await page.screenshot({
              path: path.join(
                process.env.QA_DIR,
                name + "-minimal-" + width + ".png",
              ),
            });
          }
        }
        await page
          .locator("aside")
          .getByText("Projects", { exact: true })
          .click();
        await page.getByTitle("List", { exact: true }).click();
        if (
          await page
            .locator(".actions,.card,.status,.top")
            .evaluateAll((es) =>
              es.some((e) => e.scrollWidth > e.clientWidth + 2),
            )
        ) {
          console.log("List overflow", width);
          failures++;
        }
        await page
          .locator(".card")
          .first()
          .getByRole("button", { name: "Commit", exact: true })
          .click();
        await page.locator("dialog textarea").waitFor({ timeout: 4000 });
        if (
          await page
            .locator("dialog")
            .evaluate((e) => e.scrollWidth > e.clientWidth + 2)
        ) {
          console.log("Dialog overflow", width);
          failures++;
        }
        await page.keyboard.press("Escape");
        await page.getByTitle("Grid", { exact: true }).click();
        console.log("Checked", width);
      }
    }
    await page.locator(".theme-toggle").click();
    await page.setViewportSize({ width: 1260, height: 800 });
    await page.getByTitle("Collapse sidebar").click();
    await page.locator("aside.compact").waitFor({ timeout: 5000 });
    await page.getByTitle("Expand sidebar").click();
    await page.keyboard.press("Control+k");
    await page
      .getByPlaceholder("Search projects and actions")
      .fill("History storefront-web");
    await page
      .locator(".palette")
      .getByText("History · storefront-web", { exact: true })
      .waitFor({ timeout: 15000 });
    console.log("Palette hits", await page.locator(".palette").innerText());
    await page.getByPlaceholder("Search projects and actions").press("Enter");
    await page.locator("dialog").waitFor({ timeout: 6000 });
    await page.keyboard.press("Escape");
    await page.locator("aside").getByText("Dashboard", { exact: true }).click();
    for (const [index, destination] of [
      "Projects",
      "Processes",
      "Git Center",
      "Storage",
    ].entries()) {
      await page.locator(".metricTile").nth(index).click();
      await page
        .locator("main h1")
        .getByText(destination, { exact: true })
        .waitFor({ timeout: 5000 });
      await page
        .locator("aside")
        .getByText("Dashboard", { exact: true })
        .click();
    }
    console.log("PASS compact navigation, Ctrl+K, summary shortcuts");
    await page.locator("aside").getByText("Settings", { exact: true }).click();
    await page.getByText("Preview sample dashboard").click();
    await page.waitForTimeout(600);
    if (process.env.QA_DIR)
      await page.screenshot({
        path: path.join(process.env.QA_DIR, "new-dark.png"),
      });
    await page.getByTitle("Use light theme").click();
    await page.waitForTimeout(400);
    if (process.env.QA_DIR)
      await page.screenshot({
        path: path.join(process.env.QA_DIR, "new-light.png"),
      });
    await page.evaluate(() => localStorage.setItem("gh-off", "true"));
    await page.reload();
    await page
      .locator("aside")
      .getByText("GitHub", { exact: true })
      .first()
      .click();
    for (const width of [680, 840, 980, 1368, 1920]) {
      await page.setViewportSize({ width, height: 630 });
      await page
        .locator(".connection-actions button")
        .nth(1)
        .waitFor({ timeout: 6000 });
      const [a, b] = await page
        .locator(".connection-actions button")
        .evaluateAll((nodes) =>
          nodes.map((n) => n.getBoundingClientRect().toJSON()),
        );
      if (
        !a ||
        !b ||
        Math.abs(b.left - a.right - 8) > 1 ||
        Math.abs(a.top - b.top) > 2 ||
        b.right > width
      )
        throw Error(
          "GitHub spacing at " + width + " " + JSON.stringify([a, b]),
        );
      if (process.env.QA_DIR)
        await page
          .locator(".hub section")
          .first()
          .screenshot({
            path: path.join(process.env.QA_DIR, "github-" + width + ".png"),
          });
    }
    console.log("PASS 8px GitHub button gap at five widths");
    if (failures) throw Error(failures + " layout cases with overflow");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
