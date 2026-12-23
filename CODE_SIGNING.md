# Code signing policy

DevNest 1.1.0 ships without Windows Authenticode signatures. The SignPath Foundation application was not approved. The optional signing workflow remains disabled. The project may reapply in the future.

## What the updater verifies

The Windows updater checks the installer against the signature in `latest.json` using the public key embedded in DevNest. This verification does not establish a Windows publisher identity. Manual downloads include a separate SHA-256 checksum list. See the [verification steps](docs/GETTING_STARTED.md#1-choose-a-download).

## Future Windows signing

The following controls describe the proposed process if the project obtains signing access. DevNest would submit only its own release artifacts from this public repository. User projects and third-party uploads are outside the scope of this process.

## Responsibilities

| Role | Responsible maintainer | Duties |
| --- | --- | --- |
| Author and committer | [Leofric Hudde](https://github.com/leofrichudde) | Maintain source code, build scripts and releases. |
| Reviewer | [Leofric Hudde](https://github.com/leofrichudde) | Review contributions from outside the trusted team before merging. |
| Signing approver | [Leofric Hudde](https://github.com/leofrichudde) | Review each request and explicitly approve or reject it in SignPath. |

This is a single-maintainer project. All team members must use multi-factor authentication on GitHub and SignPath. A build service may submit requests only. Signing requires human approval for every release.

## Release controls

1. Review the exact source revision, dependency locks, workflow and changes since the previous release. Use a new version tag on a reviewed commit.
2. Build from the public repository with [GitHub Actions](.github/workflows/windows.yml). Run the tests and verify the product name DevNest and matching product version for the portable executable and installer.
3. Require verified build origin, approved release tags, expected paths and product metadata in SignPath. Inspect the commit, build logs, version, artifact and signing policy before approval.
4. Verify Authenticode, timestamp, publisher and product metadata before distributing a signed file. For an installer, verify both the outer installer and the installed executable. Identify the signing status of each download in the release notes.
5. Generate SHA-256 checksums from the final files. A checksum alone does not authenticate a publisher. Never silently replace an unsigned release with signed files.

See [maintainer setup](docs/SIGNING.md), [privacy policy](PRIVACY.md), [security reporting](SECURITY.md) and [program terms](https://signpath.org/terms).
