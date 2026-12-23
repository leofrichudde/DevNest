# Windows release signing

[Code signing policy](../CODE_SIGNING.md) · [Workflow](../.github/workflows/windows.yml) · [SignPath GitHub action](https://github.com/SignPath/github-action-submit-signing-request)

Ordinary CI builds two unsigned artifacts. The manual signing job is disabled by default. It has no release publishing permission and never signs a pull request. Signing has not been tested with a live certificate.

The Foundation application was not approved. Keep the signing job disabled unless the project obtains signing access. The Tauri update signature is independent of this workflow.

## Setup after acceptance

1. Complete the Foundation onboarding and enable MFA on both accounts. Authorize the SignPath GitHub integration for this repository only. Register GitHub Actions as the trusted build source.
2. Restrict the SignPath policy to the reviewed Windows workflow, this owner and repository, and reviewed release tags. Require manual approval by the maintainer. Restrict the portable artifact to the single devnest.exe in the uploaded archive. Enforce product name DevNest and the release product version in SignPath. Confirm the assigned certificate subject and timestamp policy.
3. Configure a protected GitHub environment named `signpath` with release tag restrictions and required approval. Restrict release tag creation to trusted maintainers. Store only a submitter credential as the environment secret `SIGNPATH_API_TOKEN`. Never put a key or token in Git, logs, chat or the application form.
4. Set environment variables `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_POLICY_SLUG` and `SIGNPATH_PORTABLE_ARTIFACT_SLUG` using the values assigned by SignPath. Set the repository variable `SIGNPATH_ENABLED` to `true` only after these controls are in place.
5. For a new stable tag matching the product version, manually dispatch Windows build on that tag and select request_signing. Confirm the artifact ID and source commit in SignPath before approving. The isolated job validates the returned signature and uploads a signed portable artifact for manual review. A timeout or failed verification blocks that output.

## Installer coverage

The current NSIS installer artifact is unsigned. Signing the portable file does not change the executable already embedded in the installer. Before claiming installer coverage, agree on the NSIS integration with SignPath. Sign the final installer-specific application payload after Tauri has prepared it, package the signed payload, then sign the final setup executable. Verify both files after a clean install. Do not submit bundled third-party tools as DevNest binaries.

## Before publication

Test installation, launch, project execution and removal. Verify the expected certificate chain, timestamp and version on each final executable. Regenerate checksums after signing. Publish a new release with the exact signing status, checksums, download guide and policy links. Keep 1.0.0 unchanged.
