# Devroft

DevNest is now Devroft. Stop services and close terminals first. Install over DevNest 1.1.0 or replace the portable EXE. Keep the existing Windows profile and app data to retain your workspace, preferences and GitHub connection. Do not run both versions at once.

**A Windows desktop workspace for local projects, development services and Git.**

Find a project, start its dev server and review a commit from the same card. When your frontend needs an API, save both commands as a launch profile and start them in order.

**[Download the Windows x64 installer](https://github.com/leofrichudde/Devroft/releases/download/v1.2.0/Devroft-1.2.0-x64-setup.exe)** · [Portable EXE](https://github.com/leofrichudde/Devroft/releases/download/v1.2.0/Devroft-1.2.0-x64-portable.exe) · [Installation guide](docs/GETTING_STARTED.md) · [Verify SHA-256](https://github.com/leofrichudde/Devroft/releases/download/v1.2.0/Devroft-1.2.0-SHA256.txt)

![Devroft 1.2.0 dashboard with recent projects, Git changes, commit activity and storage usage](docs/dashboard.png)

[![Latest release](https://img.shields.io/github/v/release/leofrichudde/Devroft?color=0f766e)](https://github.com/leofrichudde/Devroft/releases/latest)
[![Release asset downloads](https://img.shields.io/github/downloads/leofrichudde/Devroft/total?color=2563eb)](https://github.com/leofrichudde/Devroft/releases)
[![Windows build](https://github.com/leofrichudde/Devroft/actions/workflows/windows.yml/badge.svg?branch=main)](https://github.com/leofrichudde/Devroft/actions/workflows/windows.yml)
![Windows x64](https://img.shields.io/badge/Windows-x64-2563eb)
[![MIT license](https://img.shields.io/badge/license-MIT-0f766e)](LICENSE)

[Website](https://leofrichudde.github.io/Devroft/) · [Demo](#demo) · [Quick start](#quick-start) · [Features](#features) · [FAQ](#faq) · [Roadmap](#roadmap) · [Build and test](#build-and-test)

## Demo

Follow a sample storefront from the dashboard to its dependencies, API startup order, open ports, Docker logs and staged Git changes. The 24-second tour uses the 1.2.0 interface with sample data.

![Devroft 1.2.0 tour starting on the dashboard and ending on the light dashboard](docs/devroft-demo.gif)

<details>
<summary>Browse still screenshots in workflow order</summary>

**1 · Dashboard** — Check recent work, activity and disk usage.

![Dashboard in dark mode](docs/dashboard.png)

**2 · Projects** — Open a folder, run a script or sync a branch.

![Six project cards with per-project Git actions](docs/projects.png)

**3 · Project details** — Check installed runtimes and package versions.

![Health checks for the storefront](docs/health.png)

![Declared npm dependencies in the storefront](docs/dependencies.png)

**4 · Launcher** — Wait for the API on port 8000 before starting the storefront.

![Startup order and recovery for two services](docs/launcher.png)

**5 · Ports and Docker** — Find the process listening on a port and inspect container logs.

![TCP ports and process IDs](docs/ports.png)

![Container status and API logs](docs/docker.png)

**6 · Git Center** — Stage one test file and keep two edits local.

![One staged file and two unstaged edits](docs/git.png)

**7 · Light theme** — Return to the dashboard with two running services.

![Dashboard in light mode](docs/light.png)

</details>

## Quick start

1. **Install or run portable.** Both editions require Windows x64 and the [WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). The installer runs per user. The portable edition runs directly. Both store preferences in your Windows profile.
2. **Add a trusted folder.** Open **Workspace → Add folder** and select a project or its parent. To explore without adding files, try **Settings → Preview sample dashboard**.
3. **Check the project.** In **Projects**, click its name and open **Health** to check runtimes, environment keys and a local port. Follow the project’s setup instructions before running it.
4. **Start the server.** Select **Run** on the project card and review the command. Devroft prefers the npm `dev` script and falls back to `start`. Read **Terminal → Process output** for the URL or error. Choose **Stop** when finished.

> **Before installing** Devroft 1.2.0 has no Windows publisher signature. Windows may show an unknown publisher warning. Download from [GitHub Releases](https://github.com/leofrichudde/Devroft/releases/latest) and [check the file hash](docs/GETTING_STARTED.md#1-choose-a-download) before running it.

| To use | Install |
| --- | --- |
| Local browsing and collections | No additional development tools |
| npm scripts and packages | [Node.js with npm](https://nodejs.org/en/download) at the version your project requires |
| Commits and branches | [Git for Windows](https://git-scm.com/install/windows) |
| GitHub browsing, cloning and publishing | Git and [GitHub CLI](https://cli.github.com/) |
| Container controls | Docker CLI with a running engine and the intended context selected |

Restart Devroft after installing tools. [Download the offline guide](https://github.com/leofrichudde/Devroft/releases/download/v1.2.0/Devroft-1.2.0-Getting-Started.html) or [read the troubleshooting steps](docs/GETTING_STARTED.md#7-troubleshooting).

## Features

Press **Ctrl+K** to find a project or action. Use the arrow keys and Enter to open it.

| Where | What you can do |
| --- | --- |
| **Dashboard** | Open running services, Git changes or storage from the summary cards. Review commit activity over time. |
| **Workspace** | Add scan folders, create Node.js, Python or Rust projects from templates and opt in to restoring a previous session. |
| **Projects · Favorites · Recent** | Switch between cards and lists, star projects, create collections and keep local notes and links. |
| **Project details** | Read the README, check npm dependencies, install packages, compare environment keys with `.env.example` and override the default editor. |
| **Processes → Launcher** | Save commands, order services, wait for ports, retry once on failure and open a local page. |
| **Processes → Resources / Ports** | Inspect CPU, memory, uptime and TCP listeners. Stop services managed by Devroft. |
| **Processes → Docker** | List existing containers in the active context, read logs, start, restart or stop a container. |
| **Terminal** | Keep PowerShell tabs active across pages, split panes and review npm output. Hiding Devroft in the tray keeps services running. |
| **Git Center** | Compare branch status across repositories, inspect diffs, stage individual files, manage local branches and browse commit history. |
| **GitHub** | Clone or publish repositories and review issues, pull requests, Actions, releases and notifications. |
| **Storage · Analytics** | Compare disk usage and project activity. Move selected generated folders to the Recycle Bin after checking that you can rebuild them. |
| **Settings** | Choose a theme and editor, schedule local scans, export settings, manage GitHub access and check for updates. |

[Changes in 1.2.0](CHANGELOG.md) · [Detailed workspace guide](docs/WORKBENCH.md)

### Run an API and frontend together

1. Open **Processes → Launcher** and name a profile `Local stack`.
2. Choose your API project first. Enter its startup command and set **Startup order & recovery → Wait for port** to its actual port, for example `8000`.
3. Choose **+ Add service**, select the frontend and enter `npm.cmd run dev` if the project defines that script.
4. Select **Save**, then **Run profile**. Review each command before confirming. A listening port lets the next service start. It does not guarantee that the API is healthy.

Use **Load profile** to refill the form next time. The list shows **No saved profiles** until you save one. Use **Restart profile** or **Stop profile** to manage active services.

### Review and sync a project

- **Commit** opens the staging view. Inspect the diff and everything already staged, including changes staged by other tools. A commit stays local until you push.
- **Push** sends committed history to the displayed destination. **Commit & Push** combines both steps. A rejected push leaves your local commit available.
- **Fetch** updates remote tracking information. **Pull** requires a clean working tree and a fast-forward. Reconcile diverged branches with your usual Git tools.
- **GitHub → Publish or push → Review** lets you check the account, destination and visibility. New repositories default to private. Check outgoing history for secrets, including files deleted in later commits.

## FAQ

### Can I use Devroft without a GitHub account?

Yes. Add a local folder to get started. For GitHub features, use **Settings → GitHub account**. Choose **Connect GitHub** for an existing CLI session or **Sign in with browser**. Check the username in the sidebar. **Disconnect** leaves GitHub CLI signed in. Switching the CLI account can affect other tools.

### Why does Windows show an unknown publisher?

The installer and portable executable lack a Windows Authenticode signature. The in-app updater verifies a separate Tauri signature before installation. See the [signing policy](CODE_SIGNING.md).

### How do I upgrade?

From DevNest 1.0.0, quit the app and install Devroft manually. From DevNest 1.1.0 or later, use **Settings → Updates → Check now**. Daily checks are optional and installation requires confirmation. Portable users should replace the executable manually. Keep a private backup of your settings.

### Why is Run disabled or Docker empty?

**Run** needs a nonempty npm `dev` or `start` script. For other commands, use a launch profile. Docker lists containers in the active context. Check `docker context show` and `docker version`, then select **Refresh containers**.

### What stays on my computer?

Workspace paths, favorites and recent folders live in SQLite. Notes, profiles and preferences use local WebView storage. Removing a scan folder leaves the files on disk. Settings exports include local paths. Keep exports private and avoid putting credentials into commands or notes.

Environment values remain plaintext on disk even when masked on screen. Review project scripts and Git hooks before running them. They run with your Windows permissions. [Privacy policy](PRIVACY.md) · [Report a security issue privately](SECURITY.md)

## Roadmap

These are ideas for feedback. There are no scheduled release dates.

- **Startup diagnostics** — Show which service blocked a launch and link directly to its logs.
- **Docker Compose** — Group containers by Compose project and show service health together.
- **Workspace portability** — Preview folder mappings before importing settings on another computer.

[Suggest a use case or report a bug](https://github.com/leofrichudde/Devroft/issues/new/choose) · [Contributing](CONTRIBUTING.md)


## Build and test

Install Node.js 24 with npm, Git, stable Rust MSVC, Visual Studio C++ Build Tools, Windows SDK and WebView2.

```powershell
npm ci
npm start
```

For a release build, close the app first.

```powershell
npm run build
cargo test --locked --release --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol
npm run package
npm run test:windows
```

Find the installer under `src-tauri/target/release/bundle/nsis`. Local builds are unsigned. The Windows test needs an interactive desktop. It runs its own app process with an isolated WebView profile and `--workspace <absolute folder>` for in-memory settings. It uses generated fixtures and loopback servers. It does not publish to GitHub.

<details>
<summary>Additional Windows and GitHub tests</summary>

Run `node tests/git-windows.cjs` to test workspace refresh and Git actions in a temporary repository. The test only allows file-based Git transport.

After building the frontend, run `node tests/layout.cjs` with Edge installed to check both themes, navigation, the project list and compact layouts with offline fixtures. Run `node tests/window-windows.cjs` to check the initial bounds, maximize and restore, and narrow layouts. Run `node tests/account-label.cjs` to verify the disconnect label without a network connection.

For an optional read-only live GitHub test, set DEVNEST_EXPECT_LOGIN to your active CLI username, then run `node tests/account-windows.cjs`. It checks account restoration, automatic loading, theme persistence and local disconnect/reconnect across three launches. It never switches the active CLI account. Add `DEVNEST_CLONE_PROFILE=1` to clone your username/username profile repository into a temporary test directory.

</details>

## License

Devroft is licensed under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.txt) for dependency licenses.

Built by [Leofric Hudde](https://github.com/leofrichudde) with Rust, Tauri 2, React and TypeScript.
