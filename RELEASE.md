# DevNest 1.1.0

A Windows desktop workspace by [Leofric Hudde](https://github.com/leofrichudde).

**[Windows installer](https://github.com/leofrichudde/DevNest/releases/download/v1.1.0/DevNest-1.1.0-x64-setup.exe)** · [Portable executable](https://github.com/leofrichudde/DevNest/releases/download/v1.1.0/DevNest-1.1.0-x64-portable.exe) · [Getting started](https://github.com/leofrichudde/DevNest/blob/main/docs/GETTING_STARTED.md) · [SHA-256 checksums](https://github.com/leofrichudde/DevNest/releases/download/v1.1.0/DevNest-1.1.0-SHA256.txt)

![DevNest main dashboard with sample data](https://raw.githubusercontent.com/leofrichudde/DevNest/main/docs/dashboard.png)

## What’s new in 1.1.0

- Create a Node.js, Python or Rust project, choose an editor and check dependencies and environment keys.
- Run services in order, wait for ports, monitor resources and control existing Docker containers.
- Split terminal sessions, save commands and restore selected workspace items.
- Review GitHub activity and check for signed installer updates on request.

[See all changes](https://github.com/leofrichudde/DevNest/blob/v1.1.0/CHANGELOG.md) · [Workspace guide](https://github.com/leofrichudde/DevNest/blob/main/docs/WORKBENCH.md)

## Demo

The tour starts on the dashboard and follows a sample project through setup, service monitoring and Git review.

![DevNest 1.1.0 walkthrough](https://raw.githubusercontent.com/leofrichudde/DevNest/main/docs/devnest-demo.gif)

[Browse screenshots](https://github.com/leofrichudde/DevNest#demo) · [Frequently asked questions](https://github.com/leofrichudde/DevNest#faq)

## Start here

Open the [offline installation guide](https://github.com/leofrichudde/DevNest/releases/download/v1.1.0/DevNest-1.1.0-Getting-Started.html) in your browser for installation steps, optional tools, first-run instructions and troubleshooting. For updated troubleshooting and signing information, use the [online guide](https://github.com/leofrichudde/DevNest/blob/main/docs/GETTING_STARTED.md).

## Installation
- **Installer** — `DevNest-1.1.0-x64-setup.exe` installs for the current user.
- **Portable** — `DevNest-1.1.0-x64-portable.exe` runs directly and stores preferences in your Windows profile.

Both require Windows x64 and [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). Verify your file against `DevNest-1.1.0-SHA256.txt`. Install [Node.js and npm](https://nodejs.org/en/download) to run npm projects, [Git](https://git-scm.com/install/windows) for repository actions and [GitHub CLI](https://cli.github.com/) to connect GitHub.

Open **Workspace → Add folder**, select a trusted project and click its name in **Projects** to check the environment.

## Code signing policy

The installer and portable executable have no Windows publisher signature. DevNest verifies in-app installer updates with a separate Tauri signature. See the current signing policy for the status of Windows code signing.

[Code signing policy](https://github.com/leofrichudde/DevNest/blob/main/CODE_SIGNING.md) · [Privacy policy](https://github.com/leofrichudde/DevNest/blob/main/PRIVACY.md) · [Report a security issue](https://github.com/leofrichudde/DevNest/security/advisories/new)

## Upgrading

If you use DevNest 1.0.0, stop running services and quit DevNest from the system tray. Run the new installer manually or replace your portable executable. Both editions use the same Windows profile. Keep a private backup of your settings.

In 1.1.0, go to **Settings → Updates** to check for a newer installer. Daily checks are optional. Installation requires confirmation. The updater verifies a Tauri signature. Windows publisher verification uses a separate certificate. Portable users should download the new portable executable manually. Windows may display an unknown publisher warning.

[MIT license](https://github.com/leofrichudde/DevNest/blob/v1.1.0/LICENSE) · [Third-party notices](https://github.com/leofrichudde/DevNest/blob/v1.1.0/THIRD_PARTY_NOTICES.txt) · [Report an issue](https://github.com/leofrichudde/DevNest/issues/new/choose)
