# Devroft 1.2.0 for Windows

DevNest is now Devroft. Stop services and close terminals first. Install over DevNest 1.1.0 or replace the portable EXE. Keep the existing Windows profile and app data to retain your workspace, preferences and GitHub connection. Do not run both versions at once.

Install Devroft, add your first project and run it locally. You can use the workspace without a GitHub account.

## 1. Choose a download

- **Recommended for most users** — Run `Devroft-1.2.0-x64-setup.exe` and follow the installer. It installs for your Windows account. Open Devroft from Start.
- **Portable** — Save `Devroft-1.2.0-x64-portable.exe` in a folder you control and open it directly. Preferences and workspace data still use your Windows profile.
- **Source code** — Choose this only if you plan to build the app. The README lists the developer tools. Running either executable requires no Rust compiler or build tools.

Both executables target **64-bit Windows on x64** and require the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). If Windows reports a missing runtime, install the Evergreen Runtime for x64 and reopen Devroft. For offline installation, download the Evergreen Standalone Installer in advance.

**Before opening the file** — Version 1.2.0 has no Windows publisher signature. Windows may show an unknown publisher warning. Use a trusted download source. Compare the SHA-256 value with the matching entry in `Devroft-1.2.0-SHA256.txt`. In PowerShell opened in the download folder, run `Get-FileHash .\Devroft-1.2.0-x64-setup.exe -Algorithm SHA256`. For portable, substitute its filename. Stop if the values differ or you cannot verify the source.

### Code signing policy

The installer and portable executable have no Windows publisher signature. Devroft verifies in-app installer updates with a separate Tauri signature. See the current signing policy for the status of Windows code signing.

[Code signing policy](https://github.com/leofrichudde/Devroft/blob/main/CODE_SIGNING.md) · [Privacy policy](https://github.com/leofrichudde/Devroft/blob/main/PRIVACY.md) · [Report a security issue](https://github.com/leofrichudde/Devroft/security/advisories/new)

If you use DevNest 1.0.0, stop running services and quit DevNest from the system tray. Run the new installer manually or replace your portable executable. Both editions use the same Windows profile. Keep a private backup of your settings.

In 1.2.0, go to **Settings → Updates** to check for a newer installer. Daily checks are optional. Installation requires confirmation. The updater verifies a Tauri signature. Windows publisher verification uses a separate certificate. Portable users should download the new portable executable manually.

## 2. Add your first project

1. Select **Add project** or **Workspace → Add folder**. Choose a trusted folder containing a project file such as `package.json`, `Cargo.toml` or a Git repository.
2. Open **Projects**. Click the project name and expand **Environment checker** to see what is available.
3. Press **Ctrl+K** to find a project or action. Use **Settings → Appearance** for light or dark mode. **Settings → Auto-refresh** controls local scans.

If a project is missing, add its own folder directly. The scanner stops at the first project in each path. Removing a folder from Workspace leaves your files on disk.

## 3. Install only the tools you need

- **Run npm projects** — Install [Node.js with npm](https://nodejs.org/en/download). Use the version your project specifies. Check `node -v` and `npm.cmd -v`.
- **Commit and sync** — Install [Git for Windows](https://git-scm.com/install/windows). Check `git --version`. Set your Git author name and email before your first commit.
- **Browse GitHub and clone projects** — Install Git and [GitHub CLI](https://cli.github.com/). Check `gh --version`. You need internet access and a GitHub account for these features.
- **Manage containers** — Install the Docker CLI and start a Docker engine. Check the active context with `docker context show` and confirm `docker version` reports a server. Open **Processes → Docker** to refresh the list and inspect logs.

Run the checks in a new PowerShell window. Close and reopen Devroft after installing tools so it picks up your updated PATH.

## 4. Run a trusted npm project

1. Read the project's README and check its scripts. For a trusted npm project with a current `package-lock.json`, run [npm.cmd ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/) in the project folder. This replaces existing node_modules and may run installation scripts. Follow the project's own instructions for other package managers.
2. In **Projects**, click **Refresh**, then **Run**. Check the folder and command before confirming. Devroft prefers the dev script and falls back to start. npm can also run pre and post hooks.
3. Read **Terminal → Process output** for the local URL or errors. Use **Stop** on the project card when finished. Quitting Devroft stops managed services. Hiding it in the system tray keeps services running.

## 5. Launch profiles

In **Processes**, you can start several projects together. The list shows **No saved profiles** until you save your first group. **Load profile** then lets you select it. Local stack is the suggested name.

1. Enter a profile name and select a stopped project. Review its PowerShell command.
2. Choose **+ Add service** to add a different project and its command. Only one command is allowed per project.
3. Select **Save**, then **Run profile**. Review the commands before confirming.
4. Next time, choose your group in **Load profile** to fill the form. Use **Run profile**, **Restart profile** or **Stop profile** when ready.

Saved groups stay on this device. Keep credentials out of commands.

## 6. Connect GitHub and sync

1. Open **Settings → GitHub account**. Select **Connect GitHub** for an existing CLI session or **Sign in with browser** and follow the prompts. Confirm the username in the sidebar.
2. Open **GitHub** and choose **Clone** on a repository. For another accessible repository, enter `owner/repository` and select **Clone by name**. Choose a destination when prompted.
3. In **Projects**, select **Commit**. Review the diff, stage only the intended files, enter a message and commit. This saves a local snapshot.
4. Use **Push** to send committed history to the displayed remote branch. Check the account, destination and files first. For a new repository, use **GitHub → Publish or push → Review**. Check visibility and exclude secrets before publishing.
5. To bring changes down, use **Fetch** to update remote information and **Pull** with a clean working tree. Devroft only allows fast-forward pulls.

**Disconnect** stops automatic reconnection in Devroft. GitHub CLI stays signed in. Switching the active CLI account can affect other apps.

## 7. Troubleshooting

- **Terminal tabs stay open** — Switching pages keeps PowerShell sessions alive. End them before installing an update.
- **Docker is empty** — Start your engine and check the active context. Devroft lists existing containers. Select **Processes → Docker → Refresh containers** after changing contexts.
- **Settings backup** — Use **Settings → Settings backup → Export settings**. Keep this file private. Review [what is included](WORKBENCH.md#restore-and-updates) before moving to another computer.

- **Run is disabled** — Check that package.json contains a nonempty dev or start script. Save changes and select Refresh. Other project types can use a trusted launch profile in Processes.
- **Project changed** — Refresh and review the new command before approving it.
- **A service exits immediately** — Read Process output for missing dependencies, required environment variables or a port already in use.
- **GitHub shows the wrong user** — Check the account in Settings and choose Switch account. Use Refresh in GitHub after reconnecting.
- **Push rejected** — Your local commit remains available. Fetch and review History. If branches diverged, reconcile them with your usual Git tools before retrying.
- **Pull is disabled** — Review and commit local changes or stash them with Git. Fetch again and check the branch.
- **Updating or removing Devroft** — Stop services and exit first. Run the new installer or replace the portable executable. To uninstall the installed version, use Windows Settings → Apps → Installed apps. Removing the portable executable can leave profile data behind.
