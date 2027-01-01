# Release Readiness Action

A configurable, language-agnostic GitHub Action and developer CLI that evaluates whether a software project satisfies release-readiness requirements before a release or deployment proceeds.

[![CI & Release Readiness](https://github.com/adamblansett/release-readiness-action/actions/workflows/ci.yml/badge.svg)](https://github.com/adamblansett/release-readiness-action/actions)
[![npm version](https://img.shields.io/npm/v/release-readiness-action.svg)](https://www.npmjs.com/package/release-readiness-action)
[![Socket Badge](https://socket.dev/api/badge/npm/package/release-readiness-action)](https://socket.dev/npm/package/release-readiness-action)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-active-brightgreen)](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.adamblansett/release-readiness-action)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22.12+-brightgreen.svg)](https://nodejs.org)
[![GitHub Marketplace](https://img.shields.io/badge/Marketplace-Release%20Readiness%20Action-green?logo=github)](https://github.com/marketplace/actions/release-readiness-action)

> **Important Release Readiness Disclaimer (Not a Production Guarantee):**
> `release-readiness-action` is an automated CI/CD release-check aid provided **"as is"**, without warranty of any kind, under the MIT License. Passing checks **do not guarantee defect-free software, security, regulatory compliance, or production readiness**; qualified engineers remain responsible for final release approval and rollback readiness.
> **AI & Automated Output Notice:** AI models and automated tools can make mistakes—outputs may be inaccurate, incomplete, outdated, or hallucinated and do not constitute financial, investment, accounting, tax, legal, or other professional advice. Always verify results independently with a qualified professional before acting or relying on them.
> **No Liability (Use at Your Own Risk):** Neither the author nor any contributors shall be held liable for any direct, indirect, incidental, consequential, financial, or other damages, losses, penalties, or decisions arising from the use of or reliance on this software or its outputs.

---

## 🎯 Overview

Shipping releases without automated quality gates leads to preventable outages, leaked API credentials, missing legal licenses, broken entry points, and deployment rollbacks.

**Release Readiness Action** enforces a comprehensive, automated pre-release evaluation checklist covering:

- **Project Structure:** Required files, directories, open-source licenses, documentation, code ownership, and CI workflow configurations.
- **Documentation Validation:** Detects missing docs, 0-byte or trivial files, and unresolved template placeholders (unfinished tasks, unfilled brackets, etc.).
- **Package Metadata (Node.js & TypeScript):** Validates semver format, package naming, licenses, and verifies that declared entry points (`main`, `module`, `types`, `bin`, `exports`) actually exist on disk after builds.
- **Local Secret Scanning:** Scans repository content for high-risk exposed credentials (AWS access keys, GitHub tokens, Slack tokens, Stripe keys, OpenAI keys, private keys, database credentials) with zero external network transmission and full value redaction.
- **Script & Build Verification:** Verifies required lifecycle scripts are declared, with safe opt-in subprocess execution.
- **Dependency Hygiene:** Checks for committed lockfiles, detects conflicting multi-manager lockfiles, and supports optional vulnerability audits.
- **Git & Release Artifacts:** Verifies clean working trees and enforces tag-to-version alignment during release tag workflows.
- **Release Checklists:** Parses and enforces completed Markdown task items (`- [x]`) in release checklists.
- **Mobile & App Store Compliance (Opt-In):** Evaluates iOS (`Info.plist`, `PrivacyInfo.xcprivacy`, entitlements, ATS), Android (`AndroidManifest.xml`, permissions, `targetSdk`, signing hygiene), Flutter (`pubspec.yaml`), React Native / Expo (`app.json`), store legal URLs, and subscription/IAP restore-purchase guardrails when enabled.
- **Model Context Protocol (MCP) Stdio Server (`--mcp`):** Run as a stdio MCP server exposing `check_release_readiness`, `scan_repo_secrets`, and `generate_sarif_report` via `npx -y release-readiness-action --mcp`.

---

## 🚀 Quick Start

### Basic Workflow Usage

Add the action to your `.github/workflows/release-readiness.yml` workflow:

```yaml
name: Release Readiness Gate

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  release:
    types: [published]

jobs:
  readiness-check:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v7

      - name: Setup Node.js
        uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: 'npm'

      - name: Install dependencies & build
        run: |
          npm ci
          npm run build

      - name: Evaluate Release Readiness
        uses: adamblansett/release-readiness-action@v1
        with:
          fail-on: error
          check-secrets: true
          output-format: all
```

---

## ⚙️ Action Inputs & Outputs

### Action Inputs

Omitted inputs defer to your configuration file (`.release-readiness.yml` / `.release-readiness.json`) before falling back to the defaults below.

| Input                | Description                                                               |    Default    | Required |
| :------------------- | :------------------------------------------------------------------------ | :-----------: | :------: |
| `config-path`        | Custom path to configuration file (`.release-readiness.yml` or `.json`)   | Auto-detected |    No    |
| `working-directory`  | Target repository root directory to evaluate                              |      `.`      |    No    |
| `fail-on`            | Minimum severity level to fail the action: `error`, `warning`, or `never` |    `error`    |    No    |
| `fail-on-secrets`    | Whether any detected credential causes immediate failure                  |    `true`     |    No    |
| `execute-scripts`    | Explicit opt-in to execute validation commands                            |    `false`    |    No    |
| `scripts-to-run`     | Comma-separated list of scripts to execute (e.g. `test,lint,build`)       |     `""`      |    No    |
| `check-secrets`      | Enable local repository secret scanning                                   |    `true`     |    No    |
| `check-uncommitted`  | Verify working tree has no uncommitted changes                            |    `false`    |    No    |
| `check-tag-version`  | Verify git tag ref matches package version (e.g. in release workflows)    |    `false`    |    No    |
| `audit-dependencies` | Run dependency vulnerability audit (`npm audit`, requires network)        |    `false`    |    No    |
| `output-format`      | Report output format: `all`, `summary`, `markdown`, `json`, or `console`  |     `all`     |    No    |
| `create-summary`     | Write GitHub Flavored Markdown summary to GitHub Actions Step Summary     |    `true`     |    No    |
| `annotate-github`    | Emit inline annotations on GitHub Pull Request diffs for findings         |    `true`     |    No    |
| `check-mobile`       | Enable opt-in mobile & app store compliance checks                        |    `false`    |    No    |
| `mobile-platforms`   | Comma-separated mobile platforms (`ios,android,flutter,expo`)             |     `all`     |    No    |

### Action Outputs

| Output            | Description                                                              |
| :---------------- | :----------------------------------------------------------------------- |
| `passed`          | Boolean string (`true` or `false`) indicating overall evaluation outcome |
| `findings-count`  | Total count of actionable findings (errors + warnings)                   |
| `errors-count`    | Total count of error findings                                            |
| `warnings-count`  | Total count of warning findings                                          |
| `report-json`     | Full structured JSON evaluation report string                            |
| `report-markdown` | GFM formatted summary of the evaluation report                           |

---

## 🛠️ Configuration File (`.release-readiness.yml`)

Projects can customize checks via `.release-readiness.yml`, `.release-readiness.json`, or a path specified in `config-path`.

```yaml
# .release-readiness.yml
failOn: error
failOnSecrets: true

structure:
  checkReadme: true
  checkLicense: true
  checkChangelog: true
  checkSecurityPolicy: true
  checkContributing: false
  checkCodeowners: false
  checkCiWorkflow: true
  requiredFiles:
    - 'docs/architecture.md'
  requiredDirectories:
    - 'src'

documentation:
  minFileSizeBytes: 20
  disallowPlaceholders: true
  placeholderPatterns:
    - 'TODO'
    - 'FIXME'
    - '[PROJECT NAME]'
    - 'LOREM IPSUM'

packageMetadata:
  enabled: true
  requireName: true
  requireVersion: true
  requireDescription: true
  requireLicense: true
  validateSemver: true
  validateEntryPoints: true
  validateFilesWhitelist: true
  checkTagVersionMatch: false

scripts:
  execute: false # Safe default: requires explicit opt-in
  requiredScripts:
    - test
    - build
  timeoutMs: 60000

secrets:
  enabled: true
  maxFileSizeKb: 512
  excludePaths:
    - 'node_modules/**'
    - 'dist/**'
    - 'build/**'
    - '.git/**'
    - 'coverage/**'
    - 'tests/**'
    - '*.lock'
    - 'package-lock.json'
    - '*.png'
    - '*.jpg'

dependencies:
  checkLockfile: true
  checkMultipleLockfiles: true
  audit: false # Safe default: requires explicit opt-in
  auditLevel: high

git:
  checkUncommitted: false
  checkBranch: false
  allowedBranches:
    - main
    - master
    - 'release/*'

checklist:
  checklistFile: 'RELEASE_CHECKLIST.md'
  requireAllCompleted: true

reporting:
  format: all
  annotateGitHub: true
  createSummary: true

mobile:
  enabled: false # Set true (or check-mobile: true) for iOS/Android/Flutter/Expo repos
  platforms:
    - ios
    - android
    - flutter
    - expo
  ios:
    requirePrivacyManifest: true
    requireUsageDescriptions: true
    disallowArbitraryLoads: true
  android:
    minTargetSdk: 35
    disallowDebuggable: true
    disallowCleartextTraffic: true
    disallowHardcodedSigningSecrets: true
  crossPlatform:
    checkVersionAlignment: true
    disallowTestKeysAndLocalEndpoints: true
  storeCompliance:
    requirePrivacyPolicyUrl: false
    requireTermsUrl: false
    requireAccountDeletionReference: false
    checkSubscriptions: true
    requireRestorePurchases: true
```

---

## 💻 Local Developer CLI

Run release readiness evaluations locally before opening a pull request or pushing tags.

This package (`release-readiness-action`) is published to the public **npm** registry (and mirrored to **GitHub Packages** as `@adamblansett/release-readiness-action`). Install globally or run directly with `npx`:

```bash
# Install globally (provides the `release-readiness` command)
npm install -g release-readiness-action

# Or run directly with npx
npx release-readiness-action

# Initialize a starter configuration file
npx release-readiness-action --init

# Evaluate with custom fail threshold
npx release-readiness-action --fail-on warning

# Output JSON report
npx release-readiness-action --json

# Output Markdown summary
npx release-readiness-action --markdown
```

<details>
<summary>Optional: Installing @adamblansett/release-readiness-action from GitHub Packages</summary>

Authenticate to GitHub Packages with a personal access token (`read:packages`) in your user `~/.npmrc`:

```ini
@adamblansett:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=YOUR_GITHUB_PAT
```

Then install globally or run with `npx`:

```bash
npm install -g @adamblansett/release-readiness-action
```

</details>

From a local clone, you can also run the built CLI directly without publishing or registry auth:

```bash
npm run build && node dist/cli.js
```

### MCP Server Quick Start

Add `release-readiness-action` to Claude Desktop, Cursor, VS Code, or Antigravity via stdio MCP (`mcpServers`):

```json
{
  "mcpServers": {
    "release-readiness": {
      "command": "npx",
      "args": ["-y", "release-readiness-action", "--mcp"]
    }
  }
}
```

Exposed MCP tools:

- `check_release_readiness` — Evaluates structure, docs, package metadata, scripts, secrets, dependencies, and optional mobile store compliance.
- `scan_repo_secrets` — Runs the local-only secret scanner and returns redacted findings.
- `generate_sarif_report` — Generates a SARIF v2.1.0 report for code scanning tools.

---

## 🔒 Security Architecture & Trust Model

1. **Secure by Default:**
   - Script and command execution is **disabled by default**. Enabling execution requires explicit workflow configuration.
   - Network calls are **disabled by default**. Dependency vulnerability auditing (`npm audit`) is opt-in only.
2. **Local-Only Secret Scanning:**
   - Secret scanning runs 100% locally on the runner. File contents are **never** transmitted to any external endpoint or remote API.
   - All detected credentials are automatically redacted (`AKIA****...****PLE`, `ghp_****...****xyz`) across all logs, summaries, annotations, and outputs.
3. **Safe Subprocess Execution:**
   - Validation scripts execute via argument arrays (`['npm', 'run', 'build']`) rather than shell-concatenated strings.
   - Commands run with bounded output capture (1MB limit) and configurable timeouts to prevent runner memory exhaustion or infinite loops.
   - Environment variables containing tokens are not dumped in diagnostics.
4. **Symlink and Path Containment:**
   - The file collector validates real paths against the repository root using canonical paths, preventing symlink traversal attacks outside the workspace.
5. **Supply-Chain Scanner Transparency (Runtime Capabilities):**
   - Static supply-chain analyzers (such as [Socket.dev](https://socket.dev/npm/package/release-readiness-action)) highlight expected runtime capabilities for a repository scanner and CLI:
     - **Subprocess (`node:child_process`):** Invoked strictly with `shell: false` and explicit argument arrays for read-only `git` status/tag queries and opt-in script execution (`execute-scripts: true` only).
     - **Filesystem (`node:fs`):** Restricted to reading the target repository workspace (with canonical path containment) and writing opt-in report outputs.
     - **Environment variables (`process.env`):** Reads only allowlisted system/temp vars for subprocess isolation plus `GITHUB_REF`, `GITHUB_HEAD_REF`, and `GITHUB_REF_NAME` inside GitHub Actions.
     - **Static URL strings:** Contains only the SARIF v2.1.0 `$schema` URL and this repository's URI — no telemetry or remote API calls are made at runtime unless `audit-dependencies: true` is opted in.

---

## 📋 Release Checklist Integration

If your project includes a `RELEASE_CHECKLIST.md` or `.github/release-checklist.md`, the action verifies that all checklist tasks are completed:

```markdown
# Release Checklist

- [x] All unit and integration tests passing
- [x] Documentation updated with new API parameters
- [x] Security audit verified
- [x] Production bundle generated and verified
```

If any item is left uncompleted (`- [ ]`), the action reports an actionable failure indicating the exact file and line number.

---

## 📱 Mobile & App Store Compliance (Opt-In)

Mobile checks are **disabled by default** (`mobile.enabled: false`) so web, backend, and library repositories incur zero noise or overhead. For iOS, Android, Flutter, or React Native / Expo apps, enable them via workflow input or `.release-readiness.yml`:

```yaml
- name: Evaluate Mobile & Store Compliance
  uses: adamblansett/release-readiness-action@v1
  with:
    check-mobile: true
    mobile-platforms: ios,android,flutter
```

When enabled, the mobile module checks:

- **iOS:** `Info.plist` versions, `PrivacyInfo.xcprivacy` manifest presence/content, non-empty `NS*UsageDescription` purpose strings, `NSUserTrackingUsageDescription` when ATT SDKs are used, `NSAllowsArbitraryLoads` ATS guard, and `.entitlements` allowlists / push environment.
- **Android:** `AndroidManifest.xml` release flags (`android:debuggable`, `android:usesCleartextTraffic`, `android:allowBackup`), forbidden/allowed permissions, Gradle `targetSdk` / `minSdk` minimums, non-placeholder `applicationId`, and hardcoded signing passwords.
- **Flutter & Expo:** `pubspec.yaml` SemVer+build validation, Expo `app.json` metadata/bundle IDs/privacy config, cross-platform version alignment, and release hygiene (`pk_test_*` keys, hardcoded `localhost`/`10.0.2.2` URLs).
- **Store & IAP Guardrails:** Optional Privacy Policy, Terms/EULA, Support, Account Deletion, and custom required URL checks, plus automatic `restorePurchases` and subscription disclosure checks when RevenueCat / StoreKit / Play Billing SDKs are detected.

---

## 🧪 Development & Testing

```bash
# Install dependencies
npm ci

# Run test suite with Vitest
npm test

# Run linter
npm run lint

# Run type check
npm run typecheck

# Format code
npm run format

# Build bundle and declarations
npm run build

# Run all quality verification gates
npm run verify
```

---

## ⚖️ Legal Disclaimer & Limitation of Liability

### 1. "AS IS" and Express Warranty Disclaimer

This software, documentation, GitHub Action workflows, and automated release verification checks are provided on an **"AS IS"** and **"AS AVAILABLE"** basis, **WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND**, either express, implied, statutory, or otherwise. To the maximum extent permitted by applicable law, the author, copyright holders, and contributors expressly disclaim all warranties, including but not limited to implied warranties of merchantability, fitness for a particular purpose, title, quiet enjoyment, and non-infringement.

### 2. CI/CD Deployment Gating & Production Non-Liability

- **Assistance Tool Only:** `release-readiness-action` is an automated verification assistant designed to enforce configurable release checklist gates within continuous integration and continuous deployment (CI/CD) pipelines.
- **No Production Reliability Guarantee:** The passage of all release readiness checks does **not** guarantee that software is free from defects, security vulnerabilities, memory leaks, performance bottlenecks, or regulatory non-compliance. Passing checks shall not be construed as a warranty of production fitness.
- **Pipeline Interruption & Deployment Delays:** The author and contributors accept no liability for deployment delays, blocked release pipelines, missed deadlines, or false positive/negative check results that either impede hotfixes or allow defective artifacts to be published.

### 3. Secret & Credential Scanning Limitations

- The secret scanner module utilizes heuristic regular expression matching to detect potential credential leaks. It is **not** an exhaustive security solution and cannot detect all possible secrets, encrypted payloads, proprietary tokens, or custom credentials.
- Users remain solely responsible for comprehensive application security, credential rotation, and enterprise secret management.

### 4. Limitation of Liability

To the maximum extent permitted by applicable law, **IN NO EVENT SHALL THE AUTHOR, COPYRIGHT HOLDERS, OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, PUNITIVE, OR CONSEQUENTIAL DAMAGES** (including, but not limited to, loss of use, data, revenue, profits, business, or goodwill; deployment downtime; pipeline failures; failed releases; data breaches; or procurement of substitute goods or services), however caused and on any theory of liability, whether in contract, strict liability, tort (including negligence or otherwise), or statute, arising in any way out of the use, reproduction, modification, distribution, or reliance upon this software, even if advised of the possibility of such damages.

### 5. Third-Party Trademarks & Non-Affiliation

All product names, logos, brands, and registered trademarks mentioned within this project (including GitHub, GitHub Actions, Node.js, and Vitest) are the property of their respective owners. Mention of these entities does not imply endorsement, sponsorship, or affiliation with the author.

---

## 📄 License

This project is open-source software licensed under the [MIT License](LICENSE).

---

## Need a Full 48-Hour Production Readiness Audit?

Pair these automated CI/MCP release checks with a comprehensive, engineer-led security, architecture, and reliability review before shipping high-stakes releases:

- **Self-Serve Audit Portal:** [https://audit.adamblansett.com/](https://audit.adamblansett.com/)
- **Fixed-Fee 48-Hour Architecture & Security Stabilization ($2,500):** [https://adamblansett.com/audit/](https://adamblansett.com/audit/)
- **Architecture Case Study & Tools:** [Release Readiness Case Study](https://adamblansett.com/portfolio/release-readiness-action/) · [Software Architecture Services](https://adamblansett.com/services/software-architecture/) · [Production Readiness Grader](https://adamblansett.com/tools/production-readiness-grader/)
