# DevNest

DevNest brings local projects, running services and Git changes into one Windows desktop app. Open a project, start its dev server and review a commit from the same card. Built by [Leofric Hudde](https://github.com/leofrichudde).

**Windows x64 · Tauri 2 · Rust · React · TypeScript · MIT**

**[Windows installer](https://github.com/leofrichudde/DevNest/releases/download/v1.1.0/DevNest-1.1.0-x64-setup.exe)** · [Portable executable](https://github.com/leofrichudde/DevNest/releases/download/v1.1.0/DevNest-1.1.0-x64-portable.exe) · [Getting started](https://github.com/leofrichudde/DevNest/blob/main/docs/GETTING_STARTED.md) · [SHA-256 checksums](https://github.com/leofrichudde/DevNest/releases/download/v1.1.0/DevNest-1.1.0-SHA256.txt)

**What’s new in 1.1.0** · [Changelog](CHANGELOG.md) · [Workspace and update guide](docs/WORKBENCH.md)


Create projects from templates, open them in your preferred editor and check dependencies before running them. Use **Processes** to monitor ports, inspect Docker logs or launch services in order. Use **Terminal** for split PowerShell sessions and **GitHub** to review repository activity.

## DevNest in action

![DevNest demo showing the dashboard, project views, command palette, Git filters and theme switch](docs/devnest-demo.gif)

The demo uses sample projects. Press **Ctrl+K** and search for **Git Center**, then choose **Uncommitted changes** to see which repositories need attention.

<details>
<summary>View still screenshots of the dashboard and project cards</summary>

![DevNest dashboard with sample projects, commit activity and storage usage](docs/dashboard.png)

![DevNest dashboard in light mode](docs/light.png)

![Run, commit, push and pull from a project card](docs/projects.png)

</details>

## Code signing policy

DevNest 1.1.0 has no Windows publisher signature. The project is seeking free signing through [SignPath Foundation](https://signpath.org/). The proposed policy covers future approved builds.

[Code signing policy](https://github.com/leofrichudde/DevNest/blob/main/CODE_SIGNING.md) · [Privacy policy](https://github.com/leofrichudde/DevNest/blob/main/PRIVACY.md) · [Report a security issue](https://github.com/leofrichudde/DevNest/security/advisories/new)

## Install on Windows

**[Installation, first project and troubleshooting](docs/GETTING_STARTED.md)** · [Download the offline guide](https://github.com/leofrichudde/DevNest/releases/download/v1.1.0/DevNest-1.1.0-Getting-Started.html)

Choose `DevNest-1.1.0-x64-setup.exe` for a per-user installation or `DevNest-1.1.0-x64-portable.exe` to run directly. Both need 64-bit Windows on x64 and the [WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). Windows may display an unknown publisher warning. Verify the download against the release checksum file before running it.

You can start with local folders. Add [Node.js and npm](https://nodejs.org/en/download) for npm projects, [Git](https://git-scm.com/install/windows) for version control and [GitHub CLI](https://cli.github.com/) for GitHub integration. Restart DevNest after installing tools. Rust and Visual Studio Build Tools are only needed to build from source.

If you use DevNest 1.0.0, stop running services and quit DevNest from the system tray. Run the new installer manually or replace your portable executable. Both editions use the same Windows profile. Keep a private backup of your settings.

In 1.1.0, go to **Settings → Updates** to check for a newer installer. Daily checks are optional. Installation requires confirmation. The updater verifies a Tauri signature. Windows publisher verification uses a separate certificate. Portable users should download the new portable executable manually.

## Your first project

1. Choose **Workspace → Add folder** and select a trusted project or a parent directory. To explore first, use **Settings → Preview sample dashboard**. Select **Demo · Exit** to return to your own files.
2. In **Projects**, click the project name and open **Environment checker**. Check runtime versions, missing environment keys and whether the port you need is available.
3. Follow the project's setup instructions. For a trusted npm project with an up-to-date lockfile, you can run `npm.cmd ci` in its directory. This replaces `node_modules` and can run installation scripts.
4. Click **Refresh**, choose **Run** and review the command. DevNest prefers `dev` and falls back to `start`. Find the server URL or error in **Terminal → Process output**. Use **Stop** when finished.

## What you can do

| Task | Where to go | What you can do there |
| --- | --- | --- |
| Check your workspace | Dashboard | Open the project list, running processes, Git changes or storage from the summary cards. Review commit activity and disk usage. |
| Organize projects | Projects, Favorites, Recent | Switch between cards and a list, star projects, filter by collection and open folders in Explorer or VS Code. |
| Inspect a project | Click its name | Read the README, browse scripts and dependencies, check a local port and keep personal notes and links. |
| Find an action | **Ctrl+K** | Search for a project or type an action such as History, Commit or Pull. Use the arrow keys and Enter to open the corresponding panel. |
| Review repositories | Git Center | Compare branches, changes and ahead/behind counts. Open a repository to review diffs, stage files or browse history. |
| Work with GitHub | GitHub | Browse owned repositories, clone by name, open a local copy or review a project for publication. |
| Run several services | Processes | Save a group of commands for different projects and start, restart or stop the group. |
| Read logs or use a shell | Terminal | View managed process output or open an interactive PowerShell session in a project directory. |
| Recover disk space | Storage | Compare project sizes and move selected generated folders to the Recycle Bin. Check that you can rebuild everything in a folder first. |
| Review activity | Analytics | Compare projects by technology and activity. Optional timing measures running services while DevNest is open. |
| Manage scan locations | Workspace | Add or remove folders. Removing a scan location leaves your files on disk. |
| Customize the app | Settings | Change the theme, schedule local refreshes and manage your GitHub connection. |

**Organizing a large workspace** — Create a group in **Projects → Collections**, then choose **Collection** on a project card. A project belongs to one collection at a time. Removing a collection leaves files on disk. Collapse the sidebar with the button beside the logo. Drag a window edge or corner to resize.

**Refresh or Fetch?** Use **Refresh** to rescan local folders. **Settings → Auto-refresh** is off by default. Choose an interval from 30 seconds to one hour. Scans pause during project and Git review. Use **Fetch** in the Git panel to update remote branch information.

## Run a frontend and API together

A launch profile saves one PowerShell command per project on this device. **Load profile** is empty until you save your first group. **Local stack** is the suggested name.

1. Open **Processes** and name the profile `Storefront`.
2. Select your frontend and check its command, for example `npm.cmd run dev`.
3. Choose **+ Add service**, select a separate API project and enter its command, for example `npm.cmd run start`. Both examples assume the corresponding scripts exist.
4. Click **Save**. Select **Run profile**, review the commands and confirm. Each project must be stopped before starting the group.
5. Next time, choose **Load profile → Storefront**. Loading fills in the form. Run it when ready, or use **Restart profile** or **Stop profile** to manage active services.

Keep passwords and tokens out of saved commands. Review suggested commands against each project's README, especially for Python, Go, Rust and .NET projects.

## Git and GitHub

### Commit and sync

- **Commit** opens a diff and staging view. Review everything staged, including files staged by other tools. Enter a message to create a local commit.
- **Push** sends committed history. **Commit & Push** combines both steps with a destination review. A rejected push leaves the local commit available. Fetch and inspect history before retrying.
- **Pull** needs a clean working tree and a fast-forward. If histories diverge, reconcile them with your usual Git tools.
- Select the branch name to create, switch, rename or delete merged local branches. Select the commit hash to browse history.

### Connect an account

DevNest checks the active GitHub CLI account at startup. Choose **Settings → GitHub account → Sign in with browser** and complete authorization. Verify the username at the bottom of the sidebar.

**Disconnect** stops automatic reconnection in DevNest and leaves GitHub CLI signed in. Switching the CLI account can affect other apps. Choose **Connect GitHub** to use the current CLI session again.

### Clone or publish

- **Clone** — Open **GitHub** to load up to 500 owned repositories. Choose **Clone** and select a parent folder. For another accessible repository, enter `owner/repository` and use **Clone by name**.
- **Publish** — Select a project under **GitHub → Publish or push** and choose **Review**. Initialize Git if prompted. Confirm the account, destination and visibility. New repositories default to private.
- **Check before sending** — For a first commit, inspect every proposed file. For an existing repository, review the full outgoing history, including previously deleted files. Keep secrets out of both. If repository creation succeeds but the push fails, review the configured origin before retrying.

## Local data and boundaries

Workspace paths, favorites and recent folders live in SQLite under the app data directory for `com.devnest.desktop`. On first launch DevNest can import the previous workspace.json. Notes, themes, profiles and optional runtime totals use local WebView storage. Keep credentials out of commands and notes. GitHub CLI manages authentication. No GitHub account is needed for local features.

Scans descend up to six levels and stop at each first project. Add nested projects separately. Avoid overlapping roots, which can count storage twice. Git status reflects the last fetch. Diff previews are limited to 60,000 characters, README previews to 40,000. The environment checker reads key names from .env.example and .env. Node dependencies are checked by folder presence. Only run trusted projects. Git hooks and repository configuration can execute commands. npm hooks and PowerShell commands execute as your Windows user. Leaving Terminal ends its interactive session. Closing the window stops managed processes.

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

[Contributing](CONTRIBUTING.md) · [Changes](CHANGELOG.md) · [MIT license](LICENSE)

Run `node tests/git-windows.cjs` to test workspace refresh and Git actions in a temporary repository. The test only allows file-based Git transport.

After building the frontend, run `node tests/layout.cjs` with Edge installed to check both themes, navigation, the project list and compact layouts with offline fixtures. Run `node tests/window-windows.cjs` to check the initial bounds, maximize and restore, and narrow layouts. Run `node tests/account-label.cjs` to verify the disconnect label without a network connection.

For an optional read-only live GitHub test, set DEVNEST_EXPECT_LOGIN to your active CLI username, then run `node tests/account-windows.cjs`. It checks account restoration, automatic loading, theme persistence and local disconnect/reconnect across three launches. It never switches the active CLI account. Add `DEVNEST_CLONE_PROFILE=1` to clone your username/username profile repository into a temporary test directory.

## License

DevNest is licensed under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.txt) for dependency licenses.
