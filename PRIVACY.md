# DevNest privacy policy

This policy covers the DevNest Windows desktop app. You can manage local projects without a DevNest account. DevNest has no developer-operated analytics or crash reporting endpoint.

## Local processing and storage

- Workspace scans inspect project folders, manifests, Git metadata, file sizes and activity. The environment checker compares key names in .env.example and .env and checks whether a chosen port can be bound on the local loopback interface.
- Project folders, favorites and recent paths are stored in devnest.sqlite3 under the Windows application data directory for com.devnest.desktop. An earlier workspace.json can be imported at first launch.
- WebView2 local storage holds preferences, collections, project notes and links, service profiles, the GitHub disconnect preference and optional process timing. Treat saved commands and notes as local plaintext. Keep secrets out of them.
- Project previews, Git diffs, command output and terminal sessions may display sensitive content. Review screenshots and logs before sharing. Local activity tracking measures service runtime while DevNest is open.

## When network connections occur

- Unless disconnected in DevNest, the app can check the current GitHub CLI identity through GitHub on startup, when connectivity returns and on window focus. Opening GitHub loads repository information. GitHub CLI manages authentication. Account switching can change the CLI account used by other apps.
- Choose **Settings → GitHub account → Disconnect** to stop automatic reconnection. This leaves the CLI signed in. Local workspace refresh does not fetch remote Git history.
- Clone, fetch, pull, push and publish contact GitHub or the configured Git remote. A push can include author details and previously committed files. Check the destination, visibility and history before confirming.
- Git, Git hooks, development tools, npm scripts and PowerShell commands run with your Windows permissions and may access other services. Their network activity depends on the project, tools and commands you choose.
- Installation may download WebView2 if missing. Windows and WebView2 may make their own update or diagnostic requests. Opening external links contacts the selected website. The app has no automatic DevNest update service.

GitHub processes repository access, downloads, sign-in and reports under the [GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). See the [Microsoft privacy statement](https://privacy.microsoft.com/en-us/privacystatement) for Windows and WebView2. SignPath is a proposed build-time provider. Running DevNest does not submit your projects or account details to SignPath.

## Your controls

Removing a workspace folder leaves project files on disk. You can remove saved profiles, edit notes and disable process timing in the app. Portable and installed builds can retain data in your Windows profile after removal. To reset local state, close DevNest, back up any notes you need and remove only the DevNest-specific data for com.devnest.desktop under Windows Roaming and Local AppData. This may also reset other DevNest installations for the same Windows user. It does not remove GitHub repositories or sign you out of GitHub CLI.

Use [GitHub issues](https://github.com/leofrichudde/DevNest/issues) for general questions. Keep personal information out of public reports. Use [private reporting](SECURITY.md) for sensitive security issues.
