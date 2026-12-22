# DevNest

Find local projects, check Git changes and run a development stack from one Windows desktop app. Built by [Leofric Hudde](https://github.com/leofrichudde).

**Windows x64 · Tauri 2 · Rust · React · TypeScript · MIT**

**[Windows installer](https://github.com/leofrichudde/DevNest/releases/download/v1.0.0/DevNest-1.0.0-x64-setup.exe)** · [Portable executable](https://github.com/leofrichudde/DevNest/releases/download/v1.0.0/DevNest-1.0.0-x64-portable.exe) · [Getting started](https://github.com/leofrichudde/DevNest/blob/v1.0.0/docs/GETTING_STARTED.md) · [SHA-256 checksums](https://github.com/leofrichudde/DevNest/releases/download/v1.0.0/DevNest-1.0.0-SHA256.txt)

![DevNest dashboard with sample projects, commit activity and storage usage](docs/dashboard.png)

<details>
<summary>Light dashboard and project actions</summary>

![DevNest dashboard in light mode](docs/light.png)

![Run, commit, push and pull from a project card](docs/projects.png)

</details>

## Install on Windows

**[Installation, first project and troubleshooting](docs/GETTING_STARTED.md)** · [Offline guide](docs/DevNest-1.0.0-Getting-Started.html)

Choose `DevNest-1.0.0-x64-setup.exe` for a per-user installation or `DevNest-1.0.0-x64-portable.exe` to run directly. Both need 64-bit Windows on x64 and the [WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). These builds are unsigned. Verify the download against the release checksum file before running it.

You can start with local folders. Add [Node.js and npm](https://nodejs.org/en/download) for npm projects, [Git](https://git-scm.com/install/windows) for version control and [GitHub CLI](https://cli.github.com/) for GitHub integration. Restart DevNest after installing tools. Rust and Visual Studio Build Tools are only needed to build from source.

## First launch

Use the per-user Windows installer or the portable executable. Both require WebView2. DevNest sizes the initial window to the available monitor area. Drag its edges or corners to resize it. The title bar switches between Maximize and Restore. Use the sun or moon in the title bar or **Settings → Appearance** to change themes. Select **Add project** and choose a trusted project or a parent folder. Open **Settings** to try a sample dashboard without running anything.

- **Ctrl+K** searches projects and actions. Type a project name with Commit, Push, Pull, Branches or History to open the corresponding review panel. Use the arrow keys and Enter to select a result.
- Select a Dashboard summary to open Projects, Processes, Git Center or Storage. The sidebar button next to the logo toggles the compact layout. DevNest remembers this preference.
- Click a project name to inspect its environment, check a local port, read its README, review changes or keep notes. In **Projects**, use **Collections** to create, rename or delete a group. Choose **Collection** on a card to assign a project or return it to **Uncategorized**. Filter by collection or search by name. A project belongs to one collection at a time. Deleting a collection leaves all files on disk.
- **Run** offers npm dev or start scripts. **Processes** saves groups of PowerShell commands for different projects. **Terminal** shows output and opens an interactive shell in a chosen directory.
- **Storage** shows disk usage and lets you review individual generated directories before moving them to the Recycle Bin.
- **Analytics** summarizes commits, frameworks and storage. Optional timing counts running services, not editor activity.

Manage the scan list in **Workspace**. Removing a folder keeps the files on disk. **Settings → Auto-refresh** can rescan local folders every 30 seconds to one hour. It starts off, remembers your selection and pauses during project and Git review. Use **Refresh** for an immediate scan. Scans do not fetch from remotes.

## Git and GitHub

In **Projects**, choose **Commit** to review diffs, stage files and write a message. Staged changes include any files staged outside DevNest. Use **Commit & Push** to confirm the destination before sending. If sending fails, the local commit remains available for **Push**. **Pull** requires a clean working tree and a fast-forward. Select the branch name to create, switch, rename or delete merged local branches. Select the commit hash to browse history. **Git Center** opens the same tools across your repositories. Use only trusted repositories. Git hooks and repository configuration can run commands.

Install Git and GitHub CLI. DevNest checks the active GitHub CLI account at startup. Opening GitHub automatically loads the repository list. Select the lower-left account area or Settings to connect, disconnect or switch. Disconnect @username is local to this app and persists after restart. It does not sign out of GitHub CLI. Switching or adding an account changes the active CLI account for other applications. To sign in, choose Sign in with browser, follow the prompts and complete authorization in the browser. The list shows up to 500 owned repositories. Use **Clone by name** for another accessible owner/repository.

Choose a local project and select **Review**. An uninitialized folder needs Git initialization first. For a first commit, DevNest uses non-ignored files with additional exclusions for common local artifacts. Review the contents for private data. Existing repositories send committed history, including previously deleted files. Uncommitted changes stay local. New repositories default to private. Push never force-updates the remote. If creation succeeds and the push fails, review the origin and retry. Local commits are not rolled back.

## Local data and boundaries

Workspace paths, favorites and recent folders live in SQLite under the app data directory for `com.devnest.desktop`. On first launch DevNest can import the previous workspace.json. Notes, themes, profiles and optional runtime totals use local WebView storage. Keep credentials out of commands and notes. GitHub CLI manages authentication. No GitHub account is needed for local features.

Scans descend up to six levels and stop at each first project. Add nested projects separately. Avoid overlapping roots, which can count storage twice. Git status reflects the last fetch. Diff previews are limited to 60,000 characters, README previews to 40,000. The environment checker reads key names from .env.example and .env. Node dependencies are checked by folder presence. Only run trusted projects. npm hooks and PowerShell commands execute as your Windows user. Leaving Terminal ends its interactive session. Closing the window stops managed processes.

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
