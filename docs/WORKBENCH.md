# DevNest 1.1.0 guide

Start with a trusted folder in **Workspace** or choose a template and a new folder name. Templates create local files only. Install Node.js with npm, Python or Rust for the corresponding template. Use **Processes → Launcher** to run a suggested command. The Node.js template listens on 127.0.0.1:3000 unless PORT is set.

## Projects

**Organizing a large workspace** — Create a group in **Projects → Collections**, then choose **Collection** on a project card. A project belongs to one collection at a time. Removing a collection leaves files on disk. Collapse the sidebar with the button beside the logo. Drag a window edge or corner to resize.

**Refresh or Fetch?** Use **Refresh** to rescan local folders. **Settings → Auto-refresh** is off by default. Choose an interval from 30 seconds to one hour. Scans pause during project and Git review. Use **Fetch** in the Git panel to update remote branch information.

Scans descend up to six levels and stop at the first project in each path. Add nested projects separately and avoid overlapping roots. Diff previews are limited to 60,000 characters and README previews to 40,000.

### Project details

Select a project name to check its health. After cloning, check runtime versions, missing environment keys and dependencies before starting it. Select **Editor** to override the editor in Settings. Custom editors receive the project folder as their first argument.

**Dependencies** can contact your configured npm registry. Install and update may change the lockfile and run third-party scripts. Review the repository first. **Environment** supports .env, .env.local, .env.development and .env.production. Compare keys with .env.example and reveal values only when needed. Save edits before switching files. These files remain plaintext on disk. Check .gitignore and remove previously tracked secrets from Git separately.

## Processes and Terminal

- Save a launch profile with one trusted PowerShell command per project. Add the database or API first, then the frontend. Enter a readiness port for a service only if it actually listens on that local TCP port. A timeout stops the services started in this attempt. TCP readiness does not verify an HTTP response.
- Retry once only for commands safe to repeat. A manually stopped service is not retried. Use the optional browser port for a local HTTP page.
- **Resources** includes child processes. **Ports** shows local TCP listeners. Stop is available for managed services only. Use **Commands** for frequently used commands. Avoid secrets in saved commands, logs and profiles.
- **Terminal** keeps tabs active across pages. Split shows the active tab with another tab. End sessions before updating. Hide to system tray keeps the app running. Open or quit from the tray menu.
- **Docker** requires a Docker CLI on PATH and an accessible engine. Check the active context before changing containers. Logs can contain sensitive data.
- **GitHub → Repository activity** uses the connected GitHub CLI account. Choose a repository and view, then load activity. Some endpoints require additional permissions.

## Git and GitHub

Select a branch name to create, switch, rename or delete merged local branches. Select a commit hash to browse history. Use **GitHub → Clone** on an owned repository or **Clone by name** with `owner/repository` for another accessible project. Choose the parent folder and inspect the cloned code before running anything.

## Restore and updates

Enable **Workspace → Restore workspace** before launching a profile or opening editors and terminals. Restore each item explicitly. Shell history and live processes are not restored. Settings backups include paths, favorites, categories and display settings. Keep backups private. Import trusted backups only and restart to apply.

Update checks are optional. They contact the latest GitHub release and require a published latest.json. The Windows installer is verified using the embedded Tauri public key before installation. This signature is separate from Windows Authenticode. Portable users should download the new portable binary separately. Version 1.0.0 requires a manual upgrade.


## Docker checks

Open **Processes → Docker**. DevNest uses the active Windows Docker CLI context. Check it with `docker context show` and verify that `docker version` reports a server. Start your engine first. Select **Refresh containers** after changing contexts. An empty list is normal when no containers exist. Create a container with Docker CLI or Compose, then use DevNest to read the latest 120 log lines or confirm a start, restart or stop. Confirm the target context before changing state, especially with a remote engine.

The optional end-to-end test requires the packaged 1.1.0 portable executable in the local release folder, a working Linux Docker context and a locally available Alpine image. It creates a temporary container with networking disabled and removes it after the test.

```powershell
docker pull alpine:3.25.1
$env:DEVNEST_DOCKER_IMAGE = "alpine:3.25.1"
$env:DEVNEST_REAL_DOCKER = "1"
node tests/docker-live.cjs
```
