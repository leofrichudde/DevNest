# Changelog

## 1.2.0 — 2026-12-24

- DevNest is now Devroft, with the Orbit icon and a refreshed workspace.
- Keep existing projects, preferences, GitHub CLI sessions and legacy settings backups.

## 1.1.0 — 2026-12-23

This version combines the productivity, project management and integration milestones into one update from 1.0.0.

### Productivity

- Choose a default editor or override it per project. Browse for a custom executable.
- Launch services in order, wait for local ports, retry failed commands once and open a local browser page.
- Monitor service CPU, memory, uptime and TCP listeners. Stop processes launched by DevNest.
- Save reusable PowerShell commands and keep services running in the system tray.
- Optionally check for signed installer updates at startup, at most once per day. Installation requires confirmation.

### Project management

- Create Node.js, Python and Rust projects from Workspace.
- Inspect runtime requirements, compare environment keys and edit masked dotenv files. Git Center blocks staging sensitive dotenv files.
- Check npm dependencies, install packages and update individual dependencies within their declared ranges.
- Remember launch profiles, editor projects and terminal folders on request. Export and import selected local settings.

### Integrations

- Open multiple PowerShell terminals, split panes and keep sessions active across pages.
- List Docker containers and inspect logs, start, stop or restart them on the active Docker context.
- Review GitHub repository stats, open issues, pull requests, Actions, releases and unread notifications. Group the two connection actions together at every window size.

## 1.0.0 — 2026-12-22

First Windows x64 release by Leofric Hudde.

[Installation and first project](docs/GETTING_STARTED.md)

- Discover local projects and inspect dependencies, README files, Git changes and history.
- Launch npm projects or saved groups of services and work in PowerShell.
- Review disk usage and move selected generated folders to the Recycle Bin.
- Check runtime versions, environment keys and local port availability.
- Browse GitHub repositories, clone, publish and push with GitHub CLI.
- Switch between light and dark appearance, use the command palette and review project activity.
- Manage folders in Workspace and schedule local scans in Settings.
- Review diffs, stage files, commit, fetch, push, pull and manage branches from Projects or Git Center.
- Create, filter, rename and delete project collections without moving files.
- Fit the startup window to the available monitor area and adapt layouts when resized.
