# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.1] - 2026-12-31

### Security

- Removed dynamic `shell` option from `executeSubprocess` and hardcoded `shell: false` in `src/utils/subprocess.ts` to eliminate shell-injection surface.

### Changed

- Unbundled third-party dependencies from `dist/cli.js` (`packages: 'external'`) and excluded `dist/action.js` from the published npm tarball while keeping it committed for GitHub Actions.
- Lowered `engines.node` from `>=24.0.0` to `>=22.12.0` (matching `commander@15`) and targeted `node22` for CLI and library builds to unlock Node.js 22 LTS.
- Added `mcp`, `mcp-server`, `model-context-protocol`, and `sarif` keywords to `package.json` for npm and MCP search discovery.
- Updated `README.md` with a Socket.dev badge, Node.js 22.12+ badge, MCP Server Quick Start configuration snippet, and supply-chain scanner capability transparency note.

### Fixed

- Corrected `smithery.yaml` and `README.md` MCP invocations to reference the unscoped public npm package (`release-readiness-action`) instead of `@adamblansett/release-readiness-action`.

## [1.3.0] - 2026-12-07

### Added

- Stdio **Model Context Protocol (MCP)** server mode (`--mcp`) exposing `check_release_readiness`, `scan_repo_secrets`, and `generate_sarif_report`.
- Added Official MCP Registry `server.json`, `smithery.yaml`, and `github-oidc` MCP registry publish workflow.

### Changed

- Added public npm publish metadata and targeted unscoped `release-readiness-action` on npm (while keeping `@adamblansett/release-readiness-action` on GitHub Packages).
- Pinned `cross-spawn` and `minimatch` overrides to resolve Dependabot alerts.

## [1.2.0] - 2026-12-06

### Added

- **SARIF v2.1.0** reporter (`src/reporters/sarif-reporter.ts`), `sarif-file` / `report-sarif` GitHub Action input/output, and `--sarif` CLI flag for code scanning integration.

## [1.1.0] - 2026-12-03

### Added

- Opt-in **Mobile & Store Compliance** check category (`mobile.enabled: false` by default so non-mobile repositories incur zero overhead or warnings):
  - **iOS (`src/checks/mobile/ios.ts`):** `Info.plist` presence and `CFBundleShortVersionString`/`CFBundleVersion` validation, `PrivacyInfo.xcprivacy` validation, `NS*UsageDescription` purpose string checks (plus App Tracking Transparency `NSUserTrackingUsageDescription` enforcement), `NSAllowsArbitraryLoads` ATS guard, optional `ITSAppUsesNonExemptEncryption` check, and `.entitlements` inspection (`aps-environment` and `allowedEntitlements` allowlisting).
  - **Android (`src/checks/mobile/android.ts`):** `AndroidManifest.xml` checks for `android:debuggable`, `android:usesCleartextTraffic`, optional `android:allowBackup`, and permission allowlist/denylist rules (`QUERY_ALL_PACKAGES`, `REQUEST_INSTALL_PACKAGES`, `MANAGE_EXTERNAL_STORAGE`); Gradle checks for `targetSdk` minimum (default `35`), optional `minSdk`, non-placeholder `applicationId`, and hardcoded signing password detection.
  - **Flutter & React Native / Expo (`src/checks/mobile/cross-platform.ts`):** `pubspec.yaml` SemVer + build number validation, Expo `app.json` metadata/identifier/privacy validation, cross-platform version alignment, and release hygiene scanning for test billing keys (`pk_test_*`) and hardcoded local/emulator HTTP endpoints.
  - **Store & Subscription/IAP Guardrails (`src/checks/mobile/store-compliance.ts`):** Optional Privacy Policy, Terms/EULA, Support, Account Deletion, and custom required URL checks, plus automatic RevenueCat/StoreKit/Google Play Billing `restorePurchases` and subscription disclosure guardrails when an IAP SDK is present.
- Added `check-mobile` and `mobile-platforms` GitHub Action inputs and `--mobile` / `--mobile-platforms` CLI options.

## [1.0.3] - 2026-11-20

### Changed

- Scoped npm package name to `@adamblansett/release-readiness-action` with `publishConfig.registry` configured for GitHub Packages (`https://npm.pkg.github.com`) and added repository `.npmrc`.
- Added `.github/workflows/publish-package.yml` to automate GitHub Packages publishing on published GitHub Releases and `workflow_dispatch`.
- Updated `README.md` Local Developer CLI instructions for installing and running `@adamblansett/release-readiness-action` from GitHub Packages.

### Fixed

- Normalized `bin.release-readiness` in `package.json` from `./dist/cli.js` to `dist/cli.js` to eliminate npm publish warnings.

## [1.0.2] - 2026-11-19

### Changed

- Migrated GitHub Action runtime (`action.yml`), bundle targets (`scripts/bundle.mjs`), CI workflow, and Node engine constraints to Node.js 24 (`node24`).
- Split build artifacts into dedicated GitHub Action (`dist/action.js`), CLI (`dist/cli.js`), and library (`dist/index.js`) entry points without committing `.map` files.
- Removed config-overriding defaults from `action.yml` inputs so omitted inputs preserve `.release-readiness.yml` / `.release-readiness.json` settings.

### Fixed

- Fixed CLI entry point execution detection across Windows paths, `npx`, and symlinks, synchronized CLI `--version` with package version, and honored config file `failOn` when `--fail-on` is omitted.
- Fixed GitHub Action input overrides so `scripts.commands` configured in files is no longer cleared when `scripts-to-run` is omitted, and added strict validation for `fail-on` and `output-format`.
- Wired `reporting.format`, `reporting.summaryFile`, and `reporting.jsonOutputFile` in the GitHub Action runner with path-containment validation.
- Fixed `checklist.requiredItems` verification to check completion in the parsed checklist rather than passing unconditionally.
- Fixed documentation placeholder matching for bracketed patterns (such as `[PROJECT NAME]` and `<INSERT`), preserved exact line numbers after fenced code blocks, and enforced `requiredDocs[].minSize` and `requiredDocs[].title`.
- Implemented `structure.checkReleaseNotes` and `secrets.includeUntracked` (`false` excludes untracked non-ignored Git files).
- Emitted `core.warning` instead of `core.error` PR annotations for `warning`-severity failed checks, and guarded invalid regexes in custom rules.
- Hardened Windows subprocess execution for `npm`/`npx`, stopped forcing `NODE_ENV=test` on user scripts, and handled cross-drive/prefix paths in `isPathInside`.

## [1.0.1] - 2026-11-18

### Security & Hardening

- Hardened Zod configuration schemas with bounded limits on string and array collection lengths to prevent memory exhaustion and collection expansion denial-of-service.
- Pinned secure dependency overrides (`@fastify/busboy`, `picomatch`, `tinypool`, `minimatch`, `glob`, `undici`) to remediate security advisories.
- Enforced automated verification with Vitest suite (75 tests passing) and code style standards.

## [1.0.0] - 2026-10-10

### Added

- Complete Release Readiness GitHub Action bundled for Node 20 runtime (`node20`).
- Local developer CLI tool (`release-readiness`).
- Modular check system:
  - Project structure checks (README, LICENSE, CHANGELOG, Security policy, Contributing, Codeowners, CI workflows).
  - Documentation content validator (detects empty files and template placeholders).
  - Node.js & TypeScript package metadata checks (semver validation, package naming, licenses, build entry points existence on disk).
  - Local repository secret scanner covering private keys, AWS, GitHub, Slack, Stripe, OpenAI, Google credentials, and committed sensitive `.env` files.
  - Script & build validation with safe argument-array subprocess runner, configurable timeouts, and output bounds.
  - Dependency metadata checks (lockfiles, multi-manager conflicts, opt-in `npm audit`).
  - Git working tree hygiene and tag-version matching checks.
  - Release checklist validator parsing Markdown `- [ ]` tasks.
  - User-defined custom pattern rules.
- Dual reporting system:
  - Terminal output with colored status badges.
  - GitHub Flavored Markdown Step Summary tables and collapsible details.
  - GitHub inline PR annotations for warnings and errors.
  - Machine-readable JSON output.
- Comprehensive automated test suite with Vitest and ESLint flat configuration.
- Packaged standalone bundle (`dist/index.js` and `dist/cli.js`) using esbuild.
