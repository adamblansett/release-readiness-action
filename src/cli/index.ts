import { Command } from 'commander';
import { writeFileSync, existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pc from 'picocolors';
import { PACKAGE_VERSION } from '../version.js';
import { loadConfig } from '../config/loader.js';
import { ReleaseReadinessEngine } from '../core/engine.js';
import { formatTerminalReport } from '../reporters/terminal-reporter.js';
import { formatMarkdownReport } from '../reporters/markdown-reporter.js';
import { formatJsonReport } from '../reporters/json-reporter.js';
import { formatSarifReport } from '../reporters/sarif-reporter.js';
import { startMcpServer } from '../mcp.js';

const STARTER_CONFIG_YAML = `# Release Readiness Action Configuration
# https://github.com/adamblansett/release-readiness-action

failOn: error
failOnSecrets: true

structure:
  checkReadme: true
  checkLicense: true
  checkChangelog: false
  checkSecurityPolicy: false
  checkContributing: false
  checkCodeowners: false
  checkCiWorkflow: true
  requiredFiles: []
  requiredDirectories: []

documentation:
  minFileSizeBytes: 20
  disallowPlaceholders: true

packageMetadata:
  enabled: true
  requireName: true
  requireVersion: true
  validateSemver: true
  validateEntryPoints: true
  validateFilesWhitelist: true

scripts:
  execute: false
  requiredScripts:
    - test
    - build

secrets:
  enabled: true
  maxFileSizeKb: 512

dependencies:
  checkLockfile: true
  checkMultipleLockfiles: true
  audit: false

git:
  checkUncommitted: false

# Opt-in mobile & app store compliance checks (disabled by default)
# mobile:
#   enabled: true
#   platforms:
#     - ios
#     - android
#     - flutter
#     - expo
`;

export async function runCli(): Promise<void> {
  if (process.argv.includes('--mcp') || process.argv[2] === 'mcp') {
    startMcpServer();
    return;
  }

  const program = new Command();

  program
    .name('release-readiness')
    .description('Evaluate software release-readiness before release or deployment')
    .version(PACKAGE_VERSION)
    .option('-c, --config <path>', 'Path to configuration file (.release-readiness.yml or .json)')
    .option('-d, --cwd <path>', 'Working directory to evaluate', '.')
    .option('--fail-on <level>', 'Fail threshold: error, warning, or never (default: error)')
    .option('--execute-scripts', 'Execute configured scripts (safe opt-in)', false)
    .option('--check-uncommitted', 'Fail if git working tree has uncommitted changes', false)
    .option('--no-secrets', 'Disable secret scanning')
    .option('--mobile', 'Enable opt-in mobile and app store compliance checks', false)
    .option(
      '--mobile-platforms <platforms>',
      'Comma-separated mobile platforms: ios, android, flutter, expo',
    )
    .option('--json', 'Output report as JSON')
    .option('--markdown', 'Output report as Markdown')
    .option('--sarif <path>', 'Write SARIF v2.1.0 report to file')
    .option('--mcp', 'Start a Model Context Protocol (MCP) JSON-RPC 2.0 stdio server')
    .option('--init', 'Generate a starter .release-readiness.yml config file');

  program.parse(process.argv);
  const opts = program.opts();

  if (opts.init) {
    const targetPath = resolve(opts.cwd, '.release-readiness.yml');
    if (existsSync(targetPath)) {
      console.error(pc.yellow(`Configuration file already exists at: ${targetPath}`));
      process.exit(1);
    }
    writeFileSync(targetPath, STARTER_CONFIG_YAML, 'utf-8');
    console.log(pc.green(`✓ Created starter configuration at: ${targetPath}`));
    process.exit(0);
  }

  try {
    const overrides: Partial<import('../config/schema.js').RawReleaseReadinessConfig> = {};

    if (opts.failOn !== undefined) {
      overrides.failOn = opts.failOn;
    }
    if (opts.executeScripts) {
      overrides.scripts = { execute: true };
    }
    if (opts.secrets === false) {
      overrides.secrets = { enabled: false };
    }
    if (opts.checkUncommitted) {
      overrides.git = { checkUncommitted: true };
    }
    if (opts.mobile || opts.mobilePlatforms !== undefined) {
      const mobileOverrides: Partial<
        NonNullable<import('../config/schema.js').RawReleaseReadinessConfig['mobile']>
      > = {};
      if (opts.mobile) {
        mobileOverrides.enabled = true;
      }
      if (typeof opts.mobilePlatforms === 'string') {
        const parsed = opts.mobilePlatforms
          .split(',')
          .map((s: string) => s.trim().toLowerCase())
          .filter((s: string) => s.length > 0);
        if (parsed.length > 0) {
          mobileOverrides.platforms = parsed as Array<'ios' | 'android' | 'flutter' | 'expo'>;
        }
      }
      overrides.mobile = mobileOverrides;
    }

    const { config, configFilePath } = loadConfig({
      cwd: opts.cwd,
      configPath: opts.config,
      overrides,
    });

    if (configFilePath && !opts.json && !opts.markdown) {
      console.log(pc.dim(`Using configuration from: ${configFilePath}`));
    }

    const engine = new ReleaseReadinessEngine(config);
    const report = await engine.evaluate();

    if (opts.sarif) {
      writeFileSync(resolve(opts.cwd, opts.sarif), formatSarifReport(report), 'utf-8');
    }

    if (opts.json) {
      console.log(formatJsonReport(report));
    } else if (opts.markdown) {
      console.log(formatMarkdownReport(report));
    } else {
      console.log(formatTerminalReport(report));
    }

    if (!report.passed) {
      process.exit(1);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(pc.red(`Error: ${msg}`));
    process.exit(2);
  }
}

function isExecutedDirectly(): boolean {
  const argvPath = process.argv[1];
  if (!argvPath) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(argvPath));
  } catch {
    return resolve(fileURLToPath(import.meta.url)) === resolve(argvPath);
  }
}

// Only invoke automatically when run as main module
if (isExecutedDirectly()) {
  runCli();
}
