#!/usr/bin/env node
// Release Readiness Action CLI


// src/cli/index.ts
import { Command } from "commander";
import { writeFileSync, existsSync as existsSync5, realpathSync as realpathSync2 } from "node:fs";
import { resolve as resolve6 } from "node:path";
import { fileURLToPath } from "node:url";
import pc2 from "picocolors";

// src/version.ts
var PACKAGE_VERSION = "1.3.1";

// src/config/loader.ts
import { existsSync, readFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { parse as parseYaml } from "yaml";
import { ZodError } from "zod";

// src/config/schema.ts
import { z } from "zod";
var CustomRuleSchema = z.object({
  id: z.string().min(1, "Rule ID is required").max(100),
  name: z.string().min(1, "Rule name is required").max(200),
  file: z.string().min(1, "Target file is required").max(1024),
  mustExist: z.boolean().optional(),
  pattern: z.string().max(4096).optional(),
  forbiddenPattern: z.string().max(4096).optional(),
  message: z.string().max(2048).optional(),
  severity: z.enum(["error", "warning", "info"]).default("error")
});
var ScriptCommandSchema = z.object({
  name: z.string().min(1, "Command name is required").max(100),
  command: z.string().min(1, "Command executable is required").max(512),
  args: z.array(z.string().max(4096)).max(200).default([]),
  timeoutMs: z.number().int().positive().max(36e5).default(6e4),
  required: z.boolean().default(true)
});
var RequiredDocSchema = z.object({
  path: z.string().min(1, "Document path is required").max(1024),
  minSize: z.number().int().nonnegative().optional(),
  title: z.string().max(200).optional()
});
var SecretPatternSchema = z.object({
  name: z.string().min(1, "Secret pattern name is required").max(100),
  pattern: z.string().min(1, "Regex pattern is required").max(4096)
});
var ReleaseReadinessConfigSchema = z.object({
  workingDirectory: z.string().default("."),
  failOn: z.enum(["error", "warning", "never"]).default("error"),
  failOnSecrets: z.boolean().default(true),
  structure: z.object({
    checkReadme: z.boolean().default(true),
    checkLicense: z.boolean().default(true),
    checkChangelog: z.boolean().default(false),
    checkSecurityPolicy: z.boolean().default(false),
    checkContributing: z.boolean().default(false),
    checkCodeowners: z.boolean().default(false),
    checkCiWorkflow: z.boolean().default(true),
    checkReleaseNotes: z.boolean().default(false),
    requiredFiles: z.array(z.string().max(1024)).max(500).default([]),
    requiredDirectories: z.array(z.string().max(1024)).max(500).default([])
  }).prefault({}),
  documentation: z.object({
    minFileSizeBytes: z.number().int().nonnegative().default(20),
    disallowPlaceholders: z.boolean().default(true),
    placeholderPatterns: z.array(z.string().max(1024)).max(200).default([
      "TODO",
      "FIXME",
      "LOREM IPSUM",
      "[PROJECT NAME]",
      "<INSERT",
      "CHANGEME",
      "REPLACE_ME",
      "COMING SOON"
    ]),
    requiredDocs: z.array(RequiredDocSchema).max(500).default([])
  }).prefault({}),
  packageMetadata: z.object({
    enabled: z.boolean().default(true),
    requireName: z.boolean().default(true),
    requireVersion: z.boolean().default(true),
    requireDescription: z.boolean().default(false),
    requireLicense: z.boolean().default(true),
    requireRepository: z.boolean().default(false),
    validateSemver: z.boolean().default(true),
    validateEntryPoints: z.boolean().default(true),
    validateFilesWhitelist: z.boolean().default(true),
    checkTagVersionMatch: z.boolean().default(false)
  }).prefault({}),
  scripts: z.object({
    execute: z.boolean().default(false),
    requiredScripts: z.array(z.string().max(1024)).max(200).default([]),
    commands: z.array(ScriptCommandSchema).max(100).default([]),
    timeoutMs: z.number().int().positive().default(6e4),
    maxOutputBytes: z.number().int().positive().default(1048576)
    // 1MB
  }).prefault({}),
  secrets: z.object({
    enabled: z.boolean().default(true),
    maxFileSizeKb: z.number().int().positive().default(512),
    excludePaths: z.array(z.string().max(1024)).max(500).default([
      "node_modules/**",
      "dist/**",
      "build/**",
      ".git/**",
      "coverage/**",
      "*.lock",
      "package-lock.json",
      "*.png",
      "*.jpg",
      "*.jpeg",
      "*.gif",
      "*.svg",
      "*.ico",
      "*.pdf",
      "*.woff",
      "*.woff2",
      "*.ttf",
      "*.eot",
      "*.mp3",
      "*.mp4"
    ]),
    includeUntracked: z.boolean().default(true),
    additionalPatterns: z.array(SecretPatternSchema).max(200).default([])
  }).prefault({}),
  dependencies: z.object({
    checkLockfile: z.boolean().default(true),
    checkMultipleLockfiles: z.boolean().default(true),
    audit: z.boolean().default(false),
    auditLevel: z.enum(["critical", "high", "moderate", "low"]).default("high")
  }).prefault({}),
  git: z.object({
    checkUncommitted: z.boolean().default(false),
    checkBranch: z.boolean().default(false),
    allowedBranches: z.array(z.string().max(1024)).max(100).default(["main", "master", "release/*"])
  }).prefault({}),
  checklist: z.object({
    checklistFile: z.string().optional(),
    requireAllCompleted: z.boolean().default(true),
    requiredItems: z.array(z.string().max(1024)).max(500).default([])
  }).prefault({}),
  reporting: z.object({
    format: z.enum(["all", "summary", "markdown", "json", "console"]).default("all"),
    summaryFile: z.string().optional(),
    jsonOutputFile: z.string().optional(),
    sarifFile: z.string().optional(),
    annotateGitHub: z.boolean().default(true),
    createSummary: z.boolean().default(true)
  }).prefault({}),
  mobile: z.object({
    enabled: z.boolean().default(false),
    platforms: z.array(z.enum(["ios", "android", "flutter", "expo"])).max(10).default(["ios", "android", "flutter", "expo"]),
    ios: z.object({
      enabled: z.boolean().default(true),
      infoPlistPath: z.string().max(1024).optional(),
      requirePrivacyManifest: z.boolean().default(true),
      requireUsageDescriptions: z.boolean().default(true),
      requireNonExemptEncryptionFlag: z.boolean().default(false),
      disallowArbitraryLoads: z.boolean().default(true),
      allowedEntitlements: z.array(z.string().max(256)).max(100).optional()
    }).prefault({}),
    android: z.object({
      enabled: z.boolean().default(true),
      manifestPath: z.string().max(1024).optional(),
      gradlePath: z.string().max(1024).optional(),
      minTargetSdk: z.number().int().positive().max(100).default(35),
      minSdk: z.number().int().positive().max(100).optional(),
      disallowDebuggable: z.boolean().default(true),
      disallowCleartextTraffic: z.boolean().default(true),
      disallowAllowBackup: z.boolean().default(false),
      disallowHardcodedSigningSecrets: z.boolean().default(true),
      allowedPermissions: z.array(z.string().max(256)).max(200).optional(),
      forbiddenPermissions: z.array(z.string().max(256)).max(100).default([
        "android.permission.QUERY_ALL_PACKAGES",
        "android.permission.REQUEST_INSTALL_PACKAGES",
        "android.permission.MANAGE_EXTERNAL_STORAGE"
      ])
    }).prefault({}),
    crossPlatform: z.object({
      checkFlutterPubspec: z.boolean().default(true),
      checkExpoConfig: z.boolean().default(true),
      checkVersionAlignment: z.boolean().default(true),
      disallowTestKeysAndLocalEndpoints: z.boolean().default(true),
      excludePaths: z.array(z.string().max(1024)).max(500).default([
        "test/**",
        "tests/**",
        "__tests__/**",
        "integration_test/**",
        "*.test.*",
        "*.spec.*",
        "*.example",
        "*.sample",
        "*.template",
        "docs/**",
        "README.md",
        "CHANGELOG.md"
      ])
    }).prefault({}),
    storeCompliance: z.object({
      requiredUrls: z.array(z.string().max(1024)).max(50).default([]),
      requirePrivacyPolicyUrl: z.boolean().default(false),
      requireTermsUrl: z.boolean().default(false),
      requireSupportUrl: z.boolean().default(false),
      requireAccountDeletionReference: z.boolean().default(false),
      checkSubscriptions: z.boolean().default(true),
      requireRestorePurchases: z.boolean().default(true),
      requireSubscriptionDisclosures: z.boolean().default(true)
    }).prefault({})
  }).prefault({}),
  customRules: z.array(CustomRuleSchema).max(500).default([])
}).strict();

// src/config/loader.ts
var CANDIDATE_CONFIG_FILES = [
  ".release-readiness.yml",
  ".release-readiness.yaml",
  ".release-readiness.json",
  "release-readiness.config.json",
  "release-readiness.config.yaml",
  "release-readiness.config.yml"
];
function deepMerge(base, override) {
  const result = { ...base };
  for (const key of Object.keys(override)) {
    const val = override[key];
    if (val === void 0) continue;
    const baseVal = result[key];
    if (val !== null && typeof val === "object" && !Array.isArray(val) && baseVal !== null && typeof baseVal === "object" && !Array.isArray(baseVal)) {
      result[key] = deepMerge(baseVal, val);
    } else {
      result[key] = val;
    }
  }
  return result;
}
function loadConfig(options = {}) {
  const cwd = options.cwd ? resolve(options.cwd) : process.cwd();
  let configFilePath = null;
  let rawFileConfig = {};
  if (options.configPath) {
    const specifiedPath = resolve(cwd, options.configPath);
    if (!existsSync(specifiedPath)) {
      throw new Error(`Config file not found at specified path: ${options.configPath}`);
    }
    configFilePath = specifiedPath;
  } else {
    for (const candidate of CANDIDATE_CONFIG_FILES) {
      const fullPath = join(cwd, candidate);
      if (existsSync(fullPath)) {
        configFilePath = fullPath;
        break;
      }
    }
  }
  if (configFilePath) {
    const content = readFileSync(configFilePath, "utf-8");
    try {
      if (configFilePath.endsWith(".json")) {
        rawFileConfig = JSON.parse(content);
      } else {
        rawFileConfig = parseYaml(content) ?? {};
      }
    } catch (parseError) {
      const msg = parseError instanceof Error ? parseError.message : String(parseError);
      throw new Error(`Failed to parse configuration file "${configFilePath}": ${msg}`, {
        cause: parseError
      });
    }
  }
  const baseConfig = { workingDirectory: cwd, ...rawFileConfig };
  const mergedRaw = options.overrides ? deepMerge(baseConfig, options.overrides) : baseConfig;
  try {
    const validated = ReleaseReadinessConfigSchema.parse(mergedRaw);
    return {
      config: validated,
      configFilePath,
      source: configFilePath ? "file" : "defaults"
    };
  } catch (error) {
    if (error instanceof ZodError) {
      const issues = error.issues.map((issue) => ` - ${issue.path.map(String).join(".")}: ${issue.message}`).join("\n");
      throw new Error(
        `Configuration validation error in ${configFilePath || "options"}:
${issues}`,
        { cause: error }
      );
    }
    throw error;
  }
}

// src/scanners/file-collector.ts
import { readdirSync, statSync, readFileSync as readFileSync2, realpathSync, existsSync as existsSync2 } from "node:fs";
import { join as join2, extname, relative as relative2, resolve as resolve3 } from "node:path";

// src/utils/path-utils.ts
import { resolve as resolve2, relative, normalize, isAbsolute, sep } from "node:path";
function isPathInside(parentPath, targetPath) {
  const rel = relative(resolve2(parentPath), resolve2(targetPath));
  return rel === "" || rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel);
}
function normalizeRelativePath(p) {
  const normalized = normalize(p).replace(/\\/g, "/");
  return normalized.replace(/^\.\//, "");
}
function matchesPattern(path, pattern) {
  const normalizedPath = normalizeRelativePath(path);
  const normalizedPattern = normalizeRelativePath(pattern);
  if (normalizedPath === normalizedPattern) {
    return true;
  }
  if (normalizedPattern.endsWith("/**")) {
    const dirPrefix = normalizedPattern.slice(0, -3);
    if (normalizedPath === dirPrefix || normalizedPath.startsWith(dirPrefix + "/")) {
      return true;
    }
  }
  if (normalizedPattern.startsWith("*.") || normalizedPattern.startsWith("**/*.")) {
    const ext = normalizedPattern.split(".").pop();
    if (ext && normalizedPath.endsWith("." + ext)) {
      return true;
    }
  }
  if (normalizedPattern === ".git" && (normalizedPath === ".git" || normalizedPath.startsWith(".git/"))) {
    return true;
  }
  if (normalizedPattern.startsWith("*")) {
    const suffix = normalizedPattern.slice(1);
    if (normalizedPath.endsWith(suffix) || normalizedPath.split("/").pop()?.endsWith(suffix)) {
      return true;
    }
  }
  return false;
}

// src/scanners/file-collector.ts
var FileCollector = class {
  workingDirectory;
  excludePatterns;
  maxFileSizeKb;
  constructor(options) {
    this.workingDirectory = resolve3(options.workingDirectory);
    this.excludePatterns = options.excludePatterns || [
      "node_modules/**",
      "dist/**",
      "build/**",
      ".git/**",
      "coverage/**",
      "*.lock",
      "package-lock.json",
      "*.png",
      "*.jpg",
      "*.jpeg",
      "*.gif",
      "*.svg",
      "*.ico",
      "*.pdf",
      "*.woff",
      "*.woff2",
      "*.ttf",
      "*.eot"
    ];
    this.maxFileSizeKb = options.maxFileSizeKb || 512;
  }
  getMaxFileSizeKb() {
    return this.maxFileSizeKb;
  }
  /**
   * Collects all eligible files within the working directory.
   */
  collect() {
    const files = [];
    const visitedRealPaths = /* @__PURE__ */ new Set();
    const walk = (currentDir) => {
      let entries;
      try {
        entries = readdirSync(currentDir);
      } catch {
        return;
      }
      for (const entry of entries) {
        const fullPath = join2(currentDir, entry);
        const relPath = normalizeRelativePath(relative2(this.workingDirectory, fullPath));
        if (this.isExcluded(relPath)) {
          continue;
        }
        let stat;
        let realPath;
        try {
          stat = statSync(fullPath);
          realPath = realpathSync(fullPath);
        } catch {
          continue;
        }
        if (!isPathInside(this.workingDirectory, realPath)) {
          continue;
        }
        if (visitedRealPaths.has(realPath)) {
          continue;
        }
        visitedRealPaths.add(realPath);
        if (stat.isDirectory()) {
          walk(fullPath);
        } else if (stat.isFile()) {
          const ext = extname(entry).toLowerCase();
          files.push({
            relativePath: relPath,
            absolutePath: fullPath,
            sizeBytes: stat.size,
            extension: ext
          });
        }
      }
    };
    walk(this.workingDirectory);
    return files;
  }
  isExcluded(relPath) {
    for (const pattern of this.excludePatterns) {
      if (matchesPattern(relPath, pattern)) {
        return true;
      }
    }
    return false;
  }
  /**
   * Creates an EngineContext for checks to safely read files.
   */
  createContext(collectedFiles) {
    const files = collectedFiles || this.collect();
    const fileMap = /* @__PURE__ */ new Map();
    for (const f of files) {
      fileMap.set(normalizeRelativePath(f.relativePath), f);
    }
    return {
      workingDirectory: this.workingDirectory,
      files,
      hasFile: (relPath) => {
        const normalized = normalizeRelativePath(relPath);
        if (fileMap.has(normalized)) return true;
        const abs = resolve3(this.workingDirectory, normalized);
        return isPathInside(this.workingDirectory, abs) && existsSync2(abs);
      },
      readFile: (relPath) => {
        const normalized = normalizeRelativePath(relPath);
        const abs = resolve3(this.workingDirectory, normalized);
        if (!isPathInside(this.workingDirectory, abs) || !existsSync2(abs)) {
          return null;
        }
        try {
          return readFileSync2(abs, "utf-8");
        } catch {
          return null;
        }
      },
      readJson: (relPath) => {
        const normalized = normalizeRelativePath(relPath);
        const abs = resolve3(this.workingDirectory, normalized);
        if (!isPathInside(this.workingDirectory, abs) || !existsSync2(abs)) {
          return null;
        }
        try {
          const content = readFileSync2(abs, "utf-8");
          return JSON.parse(content);
        } catch {
          return null;
        }
      },
      getFileSize: (relPath) => {
        const normalized = normalizeRelativePath(relPath);
        const file = fileMap.get(normalized);
        if (file) return file.sizeBytes;
        const abs = resolve3(this.workingDirectory, normalized);
        if (!isPathInside(this.workingDirectory, abs) || !existsSync2(abs)) {
          return null;
        }
        try {
          return statSync(abs).size;
        } catch {
          return null;
        }
      }
    };
  }
};

// src/utils/text.ts
function getLocationFromIndex(content, index) {
  if (index < 0 || index > content.length) {
    return { line: 1, column: 1, lineSnippet: "" };
  }
  const prefix = content.slice(0, index);
  const lines = prefix.split("\n");
  const line = lines.length;
  const lastLine = lines[lines.length - 1] ?? "";
  const column = lastLine.length + 1;
  const startOfLine = prefix.lastIndexOf("\n") + 1;
  const endOfLine = content.indexOf("\n", index);
  const fullLine = endOfLine === -1 ? content.slice(startOfLine) : content.slice(startOfLine, endOfLine);
  return {
    line,
    column,
    lineSnippet: fullLine.trim()
  };
}
function truncateText(text, maxLength) {
  if (text.length <= maxLength) {
    return text;
  }
  return text.slice(0, maxLength) + `... [truncated ${text.length - maxLength} chars]`;
}

// src/utils/redaction.ts
function redactSecret(secret) {
  if (!secret) return "";
  const clean = secret.trim();
  const len = clean.length;
  if (len <= 6) {
    return "******";
  }
  if (len <= 12) {
    return `${clean.slice(0, 2)}****${clean.slice(-2)}`;
  }
  const prefix = clean.slice(0, 4);
  const suffix = clean.slice(-3);
  return `${prefix}****...****${suffix}`;
}
function redactEvidence(evidence, matchedSecrets) {
  let redacted = evidence;
  for (const secret of matchedSecrets) {
    if (!secret || secret.length < 3) continue;
    const masked = redactSecret(secret);
    redacted = redacted.split(secret).join(masked);
  }
  return redacted;
}

// src/scanners/secret-scanner.ts
var BUILT_IN_PATTERNS = [
  {
    id: "SEC-PK-01",
    name: "Private Key Block",
    regex: /-----BEGIN (?:RSA |OPENSSH |DSA |EC |PGP |ENCRYPTED )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |OPENSSH |DSA |EC |PGP |ENCRYPTED )?PRIVATE KEY-----/g,
    extractValue: (m) => m[0].slice(0, 32)
  },
  {
    id: "SEC-AWS-01",
    name: "AWS Access Key ID",
    regex: /\b(AKIA|ABIA|ACCA|ASIA)[0-9A-Z]{16}\b/g,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-AWS-02",
    name: "AWS Secret Access Key",
    regex: /(?:aws_secret_access_key|aws_secret_key)\s*[:=]\s*["']?([A-Za-z0-9/+=]{40})["']?/gi,
    extractValue: (m) => m[1] ?? m[0]
  },
  {
    id: "SEC-GH-01",
    name: "GitHub Access Token",
    regex: /\b(?:gh[pousr]_[0-9a-zA-Z]{36,255}|github_pat_[0-9a-zA-Z_]{82})\b/g,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-SLACK-01",
    name: "Slack Token",
    regex: /\bxox[baprs]-[0-9a-zA-Z]{10,48}\b/g,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-SLACK-02",
    name: "Slack Webhook URL",
    regex: /https:\/\/hooks\.slack\.com\/services\/T[0-9A-Za-z_]{8}\/B[0-9A-Za-z_]{8,12}\/[0-9A-Za-z]{24}/g,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-STRIPE-01",
    name: "Stripe Secret Key",
    regex: /\b(?:sk|rk)_(?:live|test)_[0-9a-zA-Z]{24,34}\b/g,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-OPENAI-01",
    name: "OpenAI API Key",
    regex: /\b(?:sk-[a-zA-Z0-9]{20,48}|sk-proj-[a-zA-Z0-9_-]{48,})\b/g,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-GCP-01",
    name: "Google API Key",
    regex: /\bAIza[0-9A-Za-z\-_]{35}\b/g,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-NPM-01",
    name: "npm Access Token",
    regex: /\bnpm_[a-zA-Z0-9]{36}\b/g,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-WH-01",
    name: "Webhook Signing Secret",
    regex: /\bwhsec_[0-9a-zA-Z]{32,}\b/g,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-DB-01",
    name: "Database Connection String with Credentials",
    regex: /\b(?:postgres|postgresql|mysql|mongodb|mongodb\+srv|redis|amqp):\/\/[^/\s:@]+:[^/\s:@]+@[^/\s]+/gi,
    extractValue: (m) => m[0]
  },
  {
    id: "SEC-ASSIGN-01",
    name: "Hardcoded High-Entropy Secret Assignment",
    regex: /(?:api[_-]?key|secret[_-]?key|auth[_-]?token|access[_-]?token|client[_-]?secret)\s*[:=]\s*["']([A-Za-z0-9_\-+/]{24,})["']/gi,
    extractValue: (m) => m[1] ?? m[0]
  }
];
var IGNORED_SECRET_PLACEHOLDERS = /* @__PURE__ */ new Set([
  "your_api_key_here",
  "your_api_key",
  "change_me",
  "changeme",
  "placeholder",
  "example",
  "dummy_key",
  "dummy_token",
  "replace_me",
  "test_secret",
  "fake_secret",
  "000000000000000000000000",
  "123456789012345678901234",
  "xxxxxxxxxxxxxxxxxxxxxxxx"
]);
var SENSITIVE_ENV_FILES = [
  ".env",
  ".env.local",
  ".env.production",
  ".env.staging",
  ".env.development.local"
];
var SecretScanner = class {
  config;
  patterns;
  constructor(config) {
    this.config = config;
    this.patterns = [...BUILT_IN_PATTERNS];
    for (const add of this.config.additionalPatterns) {
      try {
        this.patterns.push({
          id: `SEC-CUSTOM-${add.name.toLowerCase().replace(/\s+/g, "-")}`,
          name: add.name,
          regex: new RegExp(add.pattern, "g")
        });
      } catch {
      }
    }
  }
  scan(context, options) {
    const results = [];
    const untrackedFiles = options?.untrackedFiles;
    if (!this.config.enabled) {
      results.push({
        id: "SEC000",
        category: "secrets",
        name: "Secret Scanning",
        status: "skip",
        severity: "info",
        message: "Secret scanning is disabled in configuration."
      });
      return results;
    }
    for (const envFile of SENSITIVE_ENV_FILES) {
      if (!this.config.includeUntracked && untrackedFiles?.has(normalizeRelativePath(envFile))) {
        continue;
      }
      if (context.hasFile(envFile)) {
        const content = context.readFile(envFile);
        if (content && content.trim().length > 0) {
          results.push({
            id: "SEC-ENV-01",
            category: "secrets",
            name: "Sensitive Environment File Present",
            status: "fail",
            severity: "error",
            message: `Sensitive environment file "${envFile}" is present in repository root. Local environment files containing credentials must never be committed.`,
            filePath: envFile,
            line: 1,
            column: 1,
            remediation: `Remove "${envFile}" from git, add it to .gitignore, and rotate any secrets that were stored in this file.`
          });
        }
      }
    }
    const maxBytes = this.config.maxFileSizeKb * 1024;
    for (const file of context.files) {
      if (!this.config.includeUntracked && untrackedFiles?.has(normalizeRelativePath(file.relativePath))) {
        continue;
      }
      if (file.sizeBytes > maxBytes) {
        continue;
      }
      const isTemplateOrExample = file.relativePath.endsWith(".example") || file.relativePath.endsWith(".template") || file.relativePath.endsWith(".sample") || file.relativePath.includes(".template.") || file.relativePath.includes(".example.") || file.relativePath.includes(".sample.");
      if (isTemplateOrExample) {
        continue;
      }
      const content = context.readFile(file.relativePath);
      if (!content) continue;
      for (const pattern of this.patterns) {
        pattern.regex.lastIndex = 0;
        let match;
        while ((match = pattern.regex.exec(content)) !== null) {
          const secretValue = pattern.extractValue ? pattern.extractValue(match) : match[0];
          const lowerVal = secretValue.toLowerCase();
          if (IGNORED_SECRET_PLACEHOLDERS.has(lowerVal) || lowerVal === "placeholder" || lowerVal === "your_api_key_here") {
            continue;
          }
          const loc = getLocationFromIndex(content, match.index);
          const maskedSecret = redactSecret(secretValue);
          const safeEvidence = redactEvidence(loc.lineSnippet, [secretValue]);
          results.push({
            id: pattern.id,
            category: "secrets",
            name: `Potential Credential Exposed: ${pattern.name}`,
            status: "fail",
            severity: "error",
            message: `Potential credential matching pattern "${pattern.name}" detected in ${file.relativePath}:${loc.line}. Redacted value: ${maskedSecret}.`,
            filePath: file.relativePath,
            line: loc.line,
            column: loc.column,
            remediation: "Remove the credential immediately, rotate the key in the service dashboard, and inject it securely via GitHub Actions Secrets or environment variables.",
            details: {
              patternName: pattern.name,
              redactedEvidence: safeEvidence
            }
          });
        }
      }
    }
    if (results.length === 0) {
      results.push({
        id: "SEC-PASS-01",
        category: "secrets",
        name: "Local Secret Scan",
        status: "pass",
        severity: "info",
        message: "No exposed credentials or sensitive environment files were detected."
      });
    }
    return results;
  }
};

// src/checks/structure.ts
import { existsSync as existsSync3, statSync as statSync2 } from "node:fs";
import { resolve as resolve4 } from "node:path";
function runStructureChecks(context, config) {
  const results = [];
  if (config.checkReadme) {
    const readmeCandidates = [
      "README.md",
      "README",
      "readme.md",
      "README.markdown",
      "readme.markdown"
    ];
    const foundReadme = readmeCandidates.find((c) => context.hasFile(c));
    if (foundReadme) {
      results.push({
        id: "STRUC-README",
        category: "structure",
        name: "README File Presence",
        status: "pass",
        severity: "info",
        filePath: foundReadme,
        message: `README file found at "${foundReadme}".`
      });
    } else {
      results.push({
        id: "STRUC-README",
        category: "structure",
        name: "README File Presence",
        status: "fail",
        severity: "error",
        filePath: "README.md",
        message: "No README file found. A project README is required to guide users and contributors.",
        remediation: "Create a README.md file in the repository root explaining the project purpose, setup, and usage."
      });
    }
  }
  if (config.checkLicense) {
    const licenseCandidates = [
      "LICENSE",
      "LICENSE.md",
      "LICENSE.txt",
      "LICENCE",
      "LICENCE.md",
      "COPYING",
      "COPYING.txt"
    ];
    const foundLicense = licenseCandidates.find((c) => context.hasFile(c));
    if (foundLicense) {
      results.push({
        id: "STRUC-LICENSE",
        category: "structure",
        name: "License File Presence",
        status: "pass",
        severity: "info",
        filePath: foundLicense,
        message: `License file found at "${foundLicense}".`
      });
    } else {
      results.push({
        id: "STRUC-LICENSE",
        category: "structure",
        name: "License File Presence",
        status: "fail",
        severity: "error",
        filePath: "LICENSE",
        message: "No open-source LICENSE file found in repository root.",
        remediation: "Add a standard open-source LICENSE file (e.g., MIT, Apache-2.0, BSD-3-Clause) to the repository root."
      });
    }
  }
  if (config.checkChangelog) {
    const changelogCandidates = [
      "CHANGELOG.md",
      "CHANGELOG",
      "changelog.md",
      "HISTORY.md",
      "RELEASES.md"
    ];
    const foundChangelog = changelogCandidates.find((c) => context.hasFile(c));
    if (foundChangelog) {
      results.push({
        id: "STRUC-CHANGELOG",
        category: "structure",
        name: "Changelog Presence",
        status: "pass",
        severity: "info",
        filePath: foundChangelog,
        message: `Changelog found at "${foundChangelog}".`
      });
    } else {
      results.push({
        id: "STRUC-CHANGELOG",
        category: "structure",
        name: "Changelog Presence",
        status: "fail",
        severity: "error",
        filePath: "CHANGELOG.md",
        message: "No CHANGELOG.md or HISTORY.md found. Release readiness requires documented version changes.",
        remediation: "Create a CHANGELOG.md file documenting version releases and changes following Keep a Changelog conventions."
      });
    }
  }
  if (config.checkSecurityPolicy) {
    const securityCandidates = [
      "SECURITY.md",
      ".github/SECURITY.md",
      "docs/SECURITY.md",
      "security.md"
    ];
    const foundSec = securityCandidates.find((c) => context.hasFile(c));
    if (foundSec) {
      results.push({
        id: "STRUC-SECURITY",
        category: "structure",
        name: "Security Policy Presence",
        status: "pass",
        severity: "info",
        filePath: foundSec,
        message: `Security policy found at "${foundSec}".`
      });
    } else {
      results.push({
        id: "STRUC-SECURITY",
        category: "structure",
        name: "Security Policy Presence",
        status: "fail",
        severity: "warning",
        filePath: "SECURITY.md",
        message: "No SECURITY.md file found. A security policy is recommended for responsible disclosure.",
        remediation: "Add a SECURITY.md file outlining vulnerability reporting procedures and response expectations."
      });
    }
  }
  if (config.checkContributing) {
    const contribCandidates = [
      "CONTRIBUTING.md",
      ".github/CONTRIBUTING.md",
      "docs/CONTRIBUTING.md",
      "contributing.md"
    ];
    const foundContrib = contribCandidates.find((c) => context.hasFile(c));
    if (foundContrib) {
      results.push({
        id: "STRUC-CONTRIB",
        category: "structure",
        name: "Contribution Guidelines Presence",
        status: "pass",
        severity: "info",
        filePath: foundContrib,
        message: `Contribution guidelines found at "${foundContrib}".`
      });
    } else {
      results.push({
        id: "STRUC-CONTRIB",
        category: "structure",
        name: "Contribution Guidelines Presence",
        status: "fail",
        severity: "warning",
        filePath: "CONTRIBUTING.md",
        message: "No CONTRIBUTING.md guidelines found.",
        remediation: "Add CONTRIBUTING.md outlining branch strategies, PR expectations, and development workflow."
      });
    }
  }
  if (config.checkCodeowners) {
    const codeownerCandidates = ["CODEOWNERS", ".github/CODEOWNERS", "docs/CODEOWNERS"];
    const foundCodeowners = codeownerCandidates.find((c) => context.hasFile(c));
    if (foundCodeowners) {
      results.push({
        id: "STRUC-CODEOWNERS",
        category: "structure",
        name: "Code Ownership Configuration",
        status: "pass",
        severity: "info",
        filePath: foundCodeowners,
        message: `Codeowners file found at "${foundCodeowners}".`
      });
    } else {
      results.push({
        id: "STRUC-CODEOWNERS",
        category: "structure",
        name: "Code Ownership Configuration",
        status: "fail",
        severity: "warning",
        filePath: ".github/CODEOWNERS",
        message: "No CODEOWNERS file configured.",
        remediation: "Create a .github/CODEOWNERS file defining responsible teams or reviewers for repository paths."
      });
    }
  }
  if (config.checkCiWorkflow) {
    const hasWorkflows = context.files.some(
      (f) => f.relativePath.startsWith(".github/workflows/") && (f.extension === ".yml" || f.extension === ".yaml")
    );
    if (hasWorkflows) {
      results.push({
        id: "STRUC-CI",
        category: "structure",
        name: "CI Workflow Configuration",
        status: "pass",
        severity: "info",
        message: "GitHub Actions workflow configurations detected in .github/workflows/."
      });
    } else {
      results.push({
        id: "STRUC-CI",
        category: "structure",
        name: "CI Workflow Configuration",
        status: "fail",
        severity: "warning",
        filePath: ".github/workflows",
        message: "No CI workflow files found in .github/workflows/. Automated testing and validation workflows should be defined.",
        remediation: "Add a GitHub Actions workflow in .github/workflows/ to test, lint, and build your project on push and PR."
      });
    }
  }
  if (config.checkReleaseNotes) {
    const releaseNotesCandidates = [
      "RELEASE_NOTES.md",
      "release-notes.md",
      "docs/RELEASE_NOTES.md",
      ".github/RELEASE_NOTES.md"
    ];
    const foundReleaseNotes = releaseNotesCandidates.find((c) => context.hasFile(c));
    if (foundReleaseNotes) {
      results.push({
        id: "STRUC-RELEASE-NOTES",
        category: "structure",
        name: "Release Notes Presence",
        status: "pass",
        severity: "info",
        filePath: foundReleaseNotes,
        message: `Release notes found at "${foundReleaseNotes}".`
      });
    } else {
      results.push({
        id: "STRUC-RELEASE-NOTES",
        category: "structure",
        name: "Release Notes Presence",
        status: "fail",
        severity: "warning",
        filePath: "RELEASE_NOTES.md",
        message: "No RELEASE_NOTES.md file found.",
        remediation: "Add a RELEASE_NOTES.md file summarizing changes, upgrade notes, and known issues for the release."
      });
    }
  }
  for (const reqFile of config.requiredFiles) {
    if (context.hasFile(reqFile)) {
      results.push({
        id: `STRUC-REQ-FILE-${reqFile.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "structure",
        name: `Required File: ${reqFile}`,
        status: "pass",
        severity: "info",
        filePath: reqFile,
        message: `Configured required file "${reqFile}" exists.`
      });
    } else {
      results.push({
        id: `STRUC-REQ-FILE-${reqFile.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "structure",
        name: `Required File: ${reqFile}`,
        status: "fail",
        severity: "error",
        filePath: reqFile,
        message: `Required file "${reqFile}" is missing.`,
        remediation: `Ensure "${reqFile}" is committed and present in the repository before release.`
      });
    }
  }
  for (const reqDir of config.requiredDirectories) {
    const dirAbs = resolve4(context.workingDirectory, reqDir);
    const exists = existsSync3(dirAbs) && statSync2(dirAbs).isDirectory();
    if (exists) {
      results.push({
        id: `STRUC-REQ-DIR-${reqDir.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "structure",
        name: `Required Directory: ${reqDir}`,
        status: "pass",
        severity: "info",
        filePath: reqDir,
        message: `Configured required directory "${reqDir}" exists.`
      });
    } else {
      results.push({
        id: `STRUC-REQ-DIR-${reqDir.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "structure",
        name: `Required Directory: ${reqDir}`,
        status: "fail",
        severity: "error",
        filePath: reqDir,
        message: `Required directory "${reqDir}" is missing.`,
        remediation: `Ensure directory "${reqDir}" exists in the repository before release.`
      });
    }
  }
  return results;
}

// src/checks/documentation.ts
function runDocumentationChecks(context, config) {
  const results = [];
  const docCandidates = [
    "README.md",
    "README",
    "LICENSE",
    "LICENSE.md",
    "CHANGELOG.md",
    "SECURITY.md",
    "CONTRIBUTING.md",
    "RELEASE_NOTES.md",
    "RELEASE_CHECKLIST.md"
  ];
  const filesToCheck = /* @__PURE__ */ new Set();
  const requiredDocMap = new Map(config.requiredDocs.map((d) => [d.path, d]));
  for (const candidate of docCandidates) {
    if (context.hasFile(candidate)) {
      filesToCheck.add(candidate);
    }
  }
  for (const reqDoc of config.requiredDocs) {
    filesToCheck.add(reqDoc.path);
  }
  for (const filePath of filesToCheck) {
    const exists = context.hasFile(filePath);
    if (!exists) {
      results.push({
        id: `DOC-REQ-${filePath.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "documentation",
        name: `Required Documentation: ${filePath}`,
        status: "fail",
        severity: "error",
        filePath,
        message: `Configured documentation file "${filePath}" does not exist.`,
        remediation: `Create the "${filePath}" documentation file.`
      });
      continue;
    }
    const reqDoc = requiredDocMap.get(filePath);
    const content = context.readFile(filePath);
    const size = context.getFileSize(filePath) ?? 0;
    const minSize = reqDoc?.minSize ?? config.minFileSizeBytes;
    if (!content || content.trim().length === 0 || size < minSize) {
      results.push({
        id: `DOC-EMPTY-${filePath.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "documentation",
        name: `Empty or Incomplete Documentation: ${filePath}`,
        status: "fail",
        severity: "error",
        filePath,
        line: 1,
        column: 1,
        message: `Documentation file "${filePath}" is empty or trivial (${size} bytes, minimum required is ${minSize} bytes).`,
        remediation: `Add meaningful content to "${filePath}". Ensure it contains accurate guidance for the release.`
      });
      continue;
    }
    let hasIssue = false;
    if (reqDoc?.title && !content.toLowerCase().includes(reqDoc.title.toLowerCase())) {
      results.push({
        id: `DOC-TITLE-${filePath.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "documentation",
        name: `Documentation Title Check: ${filePath}`,
        status: "fail",
        severity: "error",
        filePath,
        line: 1,
        column: 1,
        message: `Documentation file "${filePath}" does not contain required title "${reqDoc.title}".`,
        remediation: `Add the title or heading "${reqDoc.title}" to "${filePath}".`
      });
      hasIssue = true;
    }
    if (config.disallowPlaceholders && config.placeholderPatterns.length > 0) {
      const maskPreservingNewlines2 = (match) => match.replace(/[^\n]/g, " ");
      const textToScan = filePath.endsWith(".md") ? content.replace(/```[\s\S]*?```/g, maskPreservingNewlines2).replace(/`[^`\n]+`/g, maskPreservingNewlines2) : content;
      for (const pattern of config.placeholderPatterns) {
        const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const prefix = /^\w/.test(pattern) ? "\\b" : "";
        const suffix = /\w$/.test(pattern) ? "\\b" : "";
        const regex = new RegExp(`${prefix}${escaped}${suffix}`, "i");
        const match = regex.exec(textToScan);
        if (match) {
          const loc = getLocationFromIndex(content, match.index);
          results.push({
            id: `DOC-PLACEHOLDER-${filePath.replace(/[^a-zA-Z0-9]/g, "_")}`,
            category: "documentation",
            name: `Unresolved Placeholder in ${filePath}`,
            status: "warn",
            severity: "warning",
            filePath,
            line: loc.line,
            column: loc.column,
            message: `Unresolved placeholder "${match[0]}" found in "${filePath}" on line ${loc.line}: "${loc.lineSnippet}".`,
            remediation: `Review "${filePath}" and replace template placeholders with actual release documentation.`
          });
          hasIssue = true;
          break;
        }
      }
    }
    if (!hasIssue) {
      results.push({
        id: `DOC-VALID-${filePath.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "documentation",
        name: `Documentation Content: ${filePath}`,
        status: "pass",
        severity: "info",
        filePath,
        message: config.disallowPlaceholders ? `Documentation file "${filePath}" contains valid non-placeholder content (${size} bytes).` : `Documentation file "${filePath}" is present and non-empty (${size} bytes).`
      });
    }
  }
  return results;
}

// src/utils/subprocess.ts
import { spawn } from "node:child_process";
import { existsSync as existsSync4 } from "node:fs";
import { dirname, join as join3 } from "node:path";
var SAFE_ENV_KEYS = [
  "PATH",
  "HOME",
  "TMPDIR",
  "TMP",
  "TEMP",
  "CI",
  "NODE_ENV",
  "SystemRoot",
  "SYSTEMROOT",
  "ComSpec",
  "COMSPEC",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "PATHEXT",
  "NUMBER_OF_PROCESSORS"
];
function buildSafeEnv(extraEnv) {
  const safeEnv = {};
  for (const key of SAFE_ENV_KEYS) {
    const val = process.env[key];
    if (val !== void 0) {
      safeEnv[key] = val;
    }
  }
  if (!safeEnv.TMPDIR) {
    safeEnv.TMPDIR = process.env.TMPDIR || process.env.TMP || "/tmp";
  }
  if (extraEnv) {
    Object.assign(safeEnv, extraEnv);
  }
  return safeEnv;
}
function resolveCommand(command, args) {
  if (process.platform === "win32" && (command === "npm" || command === "npx")) {
    const cliFile = command === "npm" ? "npm-cli.js" : "npx-cli.js";
    const cliPath = join3(dirname(process.execPath), "node_modules", "npm", "bin", cliFile);
    if (existsSync4(cliPath)) {
      return {
        executable: process.execPath,
        spawnArgs: [cliPath, ...args]
      };
    }
  }
  return {
    executable: command,
    spawnArgs: args
  };
}
async function executeSubprocess(command, args = [], options = {}) {
  const {
    cwd = process.cwd(),
    timeoutMs = 6e4,
    maxOutputBytes = 1024 * 1024,
    // 1MB buffer cap to prevent OOM
    env
  } = options;
  const startTime = Date.now();
  let timedOut = false;
  let stdoutBuffer = "";
  let stderrBuffer = "";
  let stdoutTruncated = false;
  let stderrTruncated = false;
  const safeEnv = buildSafeEnv(env);
  const { executable, spawnArgs } = resolveCommand(command, args);
  return new Promise((resolve7) => {
    let child;
    try {
      child = spawn(executable, spawnArgs, {
        cwd,
        env: safeEnv,
        shell: false,
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (err) {
      return resolve7({
        command,
        args,
        exitCode: null,
        stdout: "",
        stderr: "",
        timedOut: false,
        durationMs: Date.now() - startTime,
        error: err instanceof Error ? err : new Error(String(err))
      });
    }
    let timeoutTimer = null;
    let forceKillTimer = null;
    if (timeoutMs > 0) {
      timeoutTimer = setTimeout(() => {
        timedOut = true;
        try {
          child.kill("SIGTERM");
        } catch {
        }
        forceKillTimer = setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch {
          }
        }, 2e3);
      }, timeoutMs);
    }
    child.stdout?.on("data", (chunk) => {
      if (stdoutBuffer.length < maxOutputBytes) {
        stdoutBuffer += chunk.toString("utf-8");
        if (stdoutBuffer.length >= maxOutputBytes && !stdoutTruncated) {
          stdoutTruncated = true;
          stdoutBuffer = truncateText(stdoutBuffer, maxOutputBytes) + "\n[Process stdout truncated: maximum output limit reached]";
        }
      }
    });
    child.stderr?.on("data", (chunk) => {
      if (stderrBuffer.length < maxOutputBytes) {
        stderrBuffer += chunk.toString("utf-8");
        if (stderrBuffer.length >= maxOutputBytes && !stderrTruncated) {
          stderrTruncated = true;
          stderrBuffer = truncateText(stderrBuffer, maxOutputBytes) + "\n[Process stderr truncated: maximum output limit reached]";
        }
      }
    });
    child.on("error", (err) => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (forceKillTimer) clearTimeout(forceKillTimer);
      resolve7({
        command,
        args,
        exitCode: null,
        stdout: stdoutBuffer,
        stderr: stderrBuffer,
        timedOut,
        durationMs: Date.now() - startTime,
        error: err
      });
    });
    child.on("close", (code) => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (forceKillTimer) clearTimeout(forceKillTimer);
      resolve7({
        command,
        args,
        exitCode: code,
        stdout: stdoutBuffer,
        stderr: stderrBuffer,
        timedOut,
        durationMs: Date.now() - startTime
      });
    });
  });
}

// src/utils/git.ts
async function isGitRepo(cwd) {
  const result = await executeSubprocess("git", ["rev-parse", "--is-inside-work-tree"], {
    cwd,
    timeoutMs: 5e3
  });
  return result.exitCode === 0 && result.stdout.trim() === "true";
}
async function getGitStatus(cwd) {
  const result = await executeSubprocess("git", ["status", "--porcelain"], {
    cwd,
    timeoutMs: 1e4
  });
  if (result.exitCode !== 0) {
    return {
      isClean: true,
      modified: [],
      untracked: [],
      raw: ""
    };
  }
  const lines = result.stdout.split("\n").filter((l) => l.trim().length > 0);
  const modified = [];
  const untracked = [];
  for (const line of lines) {
    const status = line.slice(0, 2);
    const file = line.slice(3).trim();
    if (status.includes("?")) {
      untracked.push(file);
    } else {
      modified.push(file);
    }
  }
  return {
    isClean: lines.length === 0,
    modified,
    untracked,
    raw: result.stdout
  };
}
async function getCurrentGitTag(cwd) {
  const githubRef = process.env.GITHUB_REF;
  if (githubRef && githubRef.startsWith("refs/tags/")) {
    return githubRef.replace("refs/tags/", "");
  }
  const result = await executeSubprocess("git", ["describe", "--tags", "--exact-match"], {
    cwd,
    timeoutMs: 5e3
  });
  if (result.exitCode === 0 && result.stdout.trim().length > 0) {
    return result.stdout.trim();
  }
  return null;
}
async function getCurrentGitBranch(cwd) {
  if (process.env.GITHUB_HEAD_REF) {
    return process.env.GITHUB_HEAD_REF;
  }
  if (process.env.GITHUB_REF_NAME) {
    return process.env.GITHUB_REF_NAME;
  }
  const result = await executeSubprocess("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
    cwd,
    timeoutMs: 5e3
  });
  if (result.exitCode === 0 && result.stdout.trim().length > 0) {
    return result.stdout.trim();
  }
  return null;
}
async function getUntrackedGitFiles(cwd) {
  const result = await executeSubprocess("git", ["ls-files", "--others", "--exclude-standard"], {
    cwd,
    timeoutMs: 1e4
  });
  if (result.exitCode !== 0) {
    return /* @__PURE__ */ new Set();
  }
  const files = result.stdout.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0).map((line) => normalizeRelativePath(line));
  return new Set(files);
}

// src/checks/package.ts
var SEMVER_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
var NPM_PACKAGE_NAME_REGEX = /^(?:@[a-z0-9-*~][a-z0-9-*._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
async function runPackageChecks(context, config) {
  const results = [];
  if (!config.enabled) {
    return results;
  }
  if (!context.hasFile("package.json")) {
    return results;
  }
  const pkgJsonRaw = context.readFile("package.json");
  if (!pkgJsonRaw) {
    results.push({
      id: "PKG-READ-ERR",
      category: "package",
      name: "Read package.json",
      status: "fail",
      severity: "error",
      filePath: "package.json",
      message: "Failed to read package.json content.",
      remediation: "Ensure package.json is accessible and readable."
    });
    return results;
  }
  let pkg;
  try {
    pkg = JSON.parse(pkgJsonRaw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({
      id: "PKG-JSON-SYNTAX",
      category: "package",
      name: "Valid package.json Syntax",
      status: "fail",
      severity: "error",
      filePath: "package.json",
      message: `package.json contains invalid JSON syntax: ${msg}`,
      remediation: "Correct JSON syntax in package.json."
    });
    return results;
  }
  if (config.requireName) {
    if (!pkg.name || typeof pkg.name !== "string" || pkg.name.trim().length === 0) {
      results.push({
        id: "PKG-NAME-REQ",
        category: "package",
        name: "Package Name Presence",
        status: "fail",
        severity: "error",
        filePath: "package.json",
        message: 'Missing or empty "name" field in package.json.',
        remediation: "Specify a valid package name in package.json."
      });
    } else {
      const isPrivate = Boolean(pkg.private);
      if (!isPrivate && !NPM_PACKAGE_NAME_REGEX.test(pkg.name)) {
        results.push({
          id: "PKG-NAME-FORMAT",
          category: "package",
          name: "Package Name Format",
          status: "warn",
          severity: "warning",
          filePath: "package.json",
          message: `Package name "${pkg.name}" does not follow standard npm naming conventions.`,
          remediation: "Use lowercase letters, numbers, hyphens, and optional scope (e.g. @scope/name)."
        });
      } else {
        results.push({
          id: "PKG-NAME-VALID",
          category: "package",
          name: "Package Name",
          status: "pass",
          severity: "info",
          filePath: "package.json",
          message: `Package name "${pkg.name}" is valid.`
        });
      }
    }
  }
  if (config.requireVersion) {
    if (!pkg.version || typeof pkg.version !== "string") {
      results.push({
        id: "PKG-VERSION-REQ",
        category: "package",
        name: "Package Version Presence",
        status: "fail",
        severity: "error",
        filePath: "package.json",
        message: 'Missing or invalid "version" field in package.json.',
        remediation: "Specify a valid version in package.json."
      });
    } else if (config.validateSemver) {
      if (!SEMVER_REGEX.test(pkg.version)) {
        results.push({
          id: "PKG-VERSION-SEMVER",
          category: "package",
          name: "Semantic Versioning Format",
          status: "fail",
          severity: "error",
          filePath: "package.json",
          message: `Version "${pkg.version}" is not a valid Semantic Version (expected format X.Y.Z[-prerelease]).`,
          remediation: "Update package.json version to comply with SemVer 2.0.0 (e.g., 1.0.0)."
        });
      } else {
        results.push({
          id: "PKG-VERSION-VALID",
          category: "package",
          name: "Package Version",
          status: "pass",
          severity: "info",
          filePath: "package.json",
          message: `Package version "${pkg.version}" conforms to SemVer.`
        });
      }
    }
  }
  if (config.requireDescription) {
    if (!pkg.description || typeof pkg.description !== "string" || pkg.description.trim().length === 0) {
      results.push({
        id: "PKG-DESC-REQ",
        category: "package",
        name: "Package Description",
        status: "fail",
        severity: "warning",
        filePath: "package.json",
        message: 'Missing or empty "description" in package.json.',
        remediation: "Add a concise description explaining what the package does."
      });
    }
  }
  if (config.requireLicense) {
    if (!pkg.license || typeof pkg.license !== "string" || pkg.license.trim().length === 0) {
      results.push({
        id: "PKG-LICENSE-REQ",
        category: "package",
        name: "Package License Field",
        status: "fail",
        severity: "warning",
        filePath: "package.json",
        message: 'Missing "license" field in package.json.',
        remediation: 'Add a valid SPDX license identifier (e.g. "MIT", "Apache-2.0") or "UNLICENSED".'
      });
    } else {
      results.push({
        id: "PKG-LICENSE-VALID",
        category: "package",
        name: "Package License",
        status: "pass",
        severity: "info",
        filePath: "package.json",
        message: `Package license declared as "${pkg.license}".`
      });
    }
  }
  if (config.requireRepository) {
    if (!pkg.repository) {
      results.push({
        id: "PKG-REPO-REQ",
        category: "package",
        name: "Repository Field",
        status: "fail",
        severity: "warning",
        filePath: "package.json",
        message: 'Missing "repository" field in package.json.',
        remediation: 'Add a "repository" field linking to the source code repository.'
      });
    }
  }
  if (config.validateEntryPoints) {
    const entryPointsToCheck = [];
    if (typeof pkg.main === "string") {
      entryPointsToCheck.push({ field: "main", path: pkg.main });
    }
    if (typeof pkg.module === "string") {
      entryPointsToCheck.push({ field: "module", path: pkg.module });
    }
    if (typeof pkg.types === "string") {
      entryPointsToCheck.push({ field: "types", path: pkg.types });
    }
    if (typeof pkg.typings === "string") {
      entryPointsToCheck.push({ field: "typings", path: pkg.typings });
    }
    if (typeof pkg.bin === "string") {
      entryPointsToCheck.push({ field: "bin", path: pkg.bin });
    } else if (pkg.bin && typeof pkg.bin === "object") {
      for (const [binName, binPath] of Object.entries(pkg.bin)) {
        if (typeof binPath === "string") {
          entryPointsToCheck.push({ field: `bin.${binName}`, path: binPath });
        }
      }
    }
    const collectExports = (exp, prefix = "exports") => {
      if (typeof exp === "string") {
        entryPointsToCheck.push({ field: prefix, path: exp });
      } else if (exp && typeof exp === "object") {
        for (const [key, val] of Object.entries(exp)) {
          collectExports(val, `${prefix}.${key}`);
        }
      }
    };
    if (pkg.exports) {
      collectExports(pkg.exports);
    }
    for (const ep of entryPointsToCheck) {
      const cleanPath = normalizeRelativePath(ep.path);
      if (cleanPath.includes("*")) continue;
      if (!context.hasFile(cleanPath)) {
        results.push({
          id: `PKG-ENTRY-MISSING-${ep.field.replace(/[^a-zA-Z0-9]/g, "_")}`,
          category: "package",
          name: `Declared Entry Point Exists: ${ep.field}`,
          status: "fail",
          severity: "error",
          filePath: "package.json",
          message: `Declared entry point "${ep.field}" points to "${cleanPath}" which does not exist on disk.`,
          remediation: `Ensure build artifacts are generated (e.g. run "npm run build") before release evaluation, or fix the "${ep.field}" path in package.json.`
        });
      } else {
        results.push({
          id: `PKG-ENTRY-VALID-${ep.field.replace(/[^a-zA-Z0-9]/g, "_")}`,
          category: "package",
          name: `Declared Entry Point Exists: ${ep.field}`,
          status: "pass",
          severity: "info",
          filePath: cleanPath,
          message: `Entry point "${ep.field}" (${cleanPath}) exists on disk.`
        });
      }
    }
  }
  if (config.validateFilesWhitelist && Array.isArray(pkg.files)) {
    const suspectPatterns = [".env", "test", "tests", "__tests__", "coverage", ".tsbuildinfo"];
    for (const entry of pkg.files) {
      if (typeof entry === "string") {
        for (const suspect of suspectPatterns) {
          if (entry === suspect || entry.startsWith(suspect + "/")) {
            results.push({
              id: `PKG-FILES-DEV-ARTIFACT-${entry.replace(/[^a-zA-Z0-9]/g, "_")}`,
              category: "package",
              name: "Package Files Whitelist",
              status: "warn",
              severity: "warning",
              filePath: "package.json",
              message: `The "files" array in package.json includes "${entry}", which may accidentally expose development artifacts in published packages.`,
              remediation: `Review the "files" array in package.json and remove unnecessary test or environment directories.`
            });
          }
        }
      }
    }
  }
  if (config.checkTagVersionMatch) {
    const gitTag = await getCurrentGitTag(context.workingDirectory);
    if (gitTag) {
      const normalizedTag = gitTag.replace(/^v/, "");
      if (normalizedTag === pkg.version) {
        results.push({
          id: "PKG-TAG-MATCH",
          category: "package",
          name: "Git Tag Version Match",
          status: "pass",
          severity: "info",
          message: `Git tag "${gitTag}" matches package.json version "${pkg.version}".`
        });
      } else {
        results.push({
          id: "PKG-TAG-MATCH",
          category: "package",
          name: "Git Tag Version Match",
          status: "fail",
          severity: "error",
          filePath: "package.json",
          message: `Git tag "${gitTag}" does not match package.json version "${pkg.version}".`,
          remediation: `Align git tag with package version or update package.json version to "${normalizedTag}".`
        });
      }
    }
  }
  return results;
}

// src/checks/scripts.ts
async function runScriptChecks(context, config) {
  const results = [];
  const pkg = context.readJson("package.json");
  const availableScripts = pkg && typeof pkg.scripts === "object" && pkg.scripts !== null ? pkg.scripts : {};
  if (config.requiredScripts.length > 0) {
    for (const scriptName of config.requiredScripts) {
      if (availableScripts[scriptName]) {
        results.push({
          id: `SCRIPT-DEF-${scriptName.replace(/[^a-zA-Z0-9]/g, "_")}`,
          category: "scripts",
          name: `Required Script Defined: "${scriptName}"`,
          status: "pass",
          severity: "info",
          filePath: "package.json",
          message: `Required script "${scriptName}" is defined in package.json.`
        });
      } else {
        results.push({
          id: `SCRIPT-DEF-${scriptName.replace(/[^a-zA-Z0-9]/g, "_")}`,
          category: "scripts",
          name: `Required Script Defined: "${scriptName}"`,
          status: "fail",
          severity: "error",
          filePath: "package.json",
          message: `Required script "${scriptName}" is not defined in package.json scripts.`,
          remediation: `Add a "${scriptName}" script to package.json scripts block.`
        });
      }
    }
  }
  if (!config.execute) {
    if (config.requiredScripts.length > 0 || config.commands.length > 0) {
      results.push({
        id: "SCRIPT-EXEC-OPTIN",
        category: "scripts",
        name: "Automated Script Execution",
        status: "skip",
        severity: "info",
        message: 'Script execution is disabled by default for security. Set "execute-scripts: true" in action inputs to run validation commands automatically.'
      });
    }
    return results;
  }
  for (const cmd of config.commands) {
    const subResult = await executeSubprocess(cmd.command, cmd.args, {
      cwd: context.workingDirectory,
      timeoutMs: cmd.timeoutMs || config.timeoutMs,
      maxOutputBytes: config.maxOutputBytes
    });
    const isSuccess = subResult.exitCode === 0;
    const isRequired = cmd.required !== false;
    if (subResult.timedOut) {
      results.push({
        id: `SCRIPT-EXEC-${cmd.name.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "scripts",
        name: `Script Execution: ${cmd.name}`,
        status: "fail",
        severity: isRequired ? "error" : "warning",
        message: `Command "${cmd.command} ${cmd.args.join(" ")}" timed out after ${cmd.timeoutMs || config.timeoutMs}ms.`,
        remediation: "Investigate hanging operations or increase the command timeout setting.",
        details: {
          timedOut: true,
          durationMs: subResult.durationMs
        }
      });
    } else if (subResult.error) {
      results.push({
        id: `SCRIPT-EXEC-${cmd.name.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "scripts",
        name: `Script Execution: ${cmd.name}`,
        status: "fail",
        severity: isRequired ? "error" : "warning",
        message: `Failed to spawn executable "${cmd.command}": ${subResult.error.message}`,
        remediation: `Ensure "${cmd.command}" is installed and available on PATH in the runner environment.`
      });
    } else if (!isSuccess) {
      const outputSnippet = truncateText(
        (subResult.stderr || subResult.stdout || "Command failed with exit code " + subResult.exitCode).trim(),
        500
      );
      results.push({
        id: `SCRIPT-EXEC-${cmd.name.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "scripts",
        name: `Script Execution: ${cmd.name}`,
        status: "fail",
        severity: isRequired ? "error" : "warning",
        message: `Command "${cmd.command} ${cmd.args.join(" ")}" failed with exit code ${subResult.exitCode}. Output: ${outputSnippet}`,
        remediation: `Resolve build/test errors causing "${cmd.name}" to exit with code ${subResult.exitCode}.`,
        details: {
          exitCode: subResult.exitCode,
          durationMs: subResult.durationMs
        }
      });
    } else {
      results.push({
        id: `SCRIPT-EXEC-${cmd.name.replace(/[^a-zA-Z0-9]/g, "_")}`,
        category: "scripts",
        name: `Script Execution: ${cmd.name}`,
        status: "pass",
        severity: "info",
        message: `Command "${cmd.command} ${cmd.args.join(" ")}" completed successfully in ${subResult.durationMs}ms.`,
        details: {
          durationMs: subResult.durationMs
        }
      });
    }
  }
  return results;
}

// src/checks/dependencies.ts
var KNOWN_LOCKFILES = [
  { name: "package-lock.json", manager: "npm" },
  { name: "pnpm-lock.yaml", manager: "pnpm" },
  { name: "yarn.lock", manager: "yarn" },
  { name: "bun.lockb", manager: "bun" }
];
async function runDependencyChecks(context, config) {
  const results = [];
  const hasPackageJson = context.hasFile("package.json");
  if (!hasPackageJson) {
    return results;
  }
  const pkg = context.readJson("package.json");
  const detectedLockfiles = KNOWN_LOCKFILES.filter((l) => context.hasFile(l.name));
  if (config.checkLockfile) {
    if (detectedLockfiles.length === 0) {
      results.push({
        id: "DEP-LOCKFILE-MISSING",
        category: "dependencies",
        name: "Lockfile Presence",
        status: "fail",
        severity: "error",
        filePath: "package.json",
        message: "No dependency lockfile detected (package-lock.json, pnpm-lock.yaml, yarn.lock, bun.lockb). A committed lockfile is required for deterministic release builds.",
        remediation: 'Run your package manager install command (e.g., "npm install") and commit the generated lockfile to version control.'
      });
    } else {
      const lockNames = detectedLockfiles.map((l) => l.name).join(", ");
      results.push({
        id: "DEP-LOCKFILE-FOUND",
        category: "dependencies",
        name: "Lockfile Presence",
        status: "pass",
        severity: "info",
        filePath: detectedLockfiles[0]?.name,
        message: `Committed dependency lockfile detected: ${lockNames}.`
      });
    }
  }
  if (config.checkMultipleLockfiles && detectedLockfiles.length > 1) {
    const lockNames = detectedLockfiles.map((l) => l.name).join(", ");
    results.push({
      id: "DEP-LOCKFILE-CONFLICT",
      category: "dependencies",
      name: "Consistent Lockfile Configuration",
      status: "warn",
      severity: "warning",
      message: `Multiple conflicting lockfiles detected in repository root: ${lockNames}. This can lead to non-deterministic dependency installations across environments.`,
      remediation: "Standardize on a single package manager for the repository and delete superseded lockfiles."
    });
  }
  if (pkg && typeof pkg.packageManager === "string" && detectedLockfiles.length > 0) {
    const declaredManager = pkg.packageManager.split("@")[0]?.toLowerCase();
    const matchesAny = detectedLockfiles.some((l) => l.manager === declaredManager);
    if (!matchesAny) {
      results.push({
        id: "DEP-MANAGER-MISMATCH",
        category: "dependencies",
        name: "Package Manager Consistency",
        status: "warn",
        severity: "warning",
        filePath: "package.json",
        message: `package.json specifies packageManager "${pkg.packageManager}", but lockfile present is for ${detectedLockfiles.map((l) => l.manager).join(", ")}.`,
        remediation: "Ensure the lockfile matches the package manager specified in package.json."
      });
    }
  }
  if (config.audit) {
    const auditRes = await executeSubprocess("npm", ["audit", "--json"], {
      cwd: context.workingDirectory,
      timeoutMs: 3e4
    });
    if (auditRes.timedOut) {
      results.push({
        id: "DEP-AUDIT-TIMEOUT",
        category: "dependencies",
        name: "Dependency Vulnerability Audit",
        status: "fail",
        severity: "warning",
        message: "npm audit timed out after 30 seconds.",
        remediation: "Check network connectivity or runner registry configuration."
      });
    } else if (auditRes.error) {
      results.push({
        id: "DEP-AUDIT-EXEC-ERR",
        category: "dependencies",
        name: "Dependency Vulnerability Audit",
        status: "warn",
        severity: "warning",
        message: `Failed to execute npm audit: ${auditRes.error.message}`,
        remediation: "Ensure npm is available in the runner environment."
      });
    } else {
      try {
        const auditData = JSON.parse(auditRes.stdout);
        const vulns = auditData.metadata?.vulnerabilities || auditData.vulnerabilities || {};
        const criticalCount = vulns.critical || 0;
        const highCount = vulns.high || 0;
        const moderateCount = vulns.moderate || 0;
        const totalCount = (vulns.total !== void 0 ? vulns.total : criticalCount + highCount + moderateCount) || 0;
        const meetsThreshold = config.auditLevel === "critical" && criticalCount > 0 || config.auditLevel === "high" && (criticalCount > 0 || highCount > 0) || config.auditLevel === "moderate" && (criticalCount > 0 || highCount > 0 || moderateCount > 0) || config.auditLevel === "low" && totalCount > 0;
        if (meetsThreshold) {
          results.push({
            id: "DEP-AUDIT-VULNS",
            category: "dependencies",
            name: "Dependency Vulnerability Audit",
            status: "fail",
            severity: "error",
            message: `Dependency audit detected vulnerabilities exceeding ${config.auditLevel} threshold (Critical: ${criticalCount}, High: ${highCount}, Moderate: ${moderateCount}).`,
            remediation: 'Run "npm audit fix" or upgrade vulnerable dependencies before release.',
            details: { vulnerabilities: vulns }
          });
        } else {
          results.push({
            id: "DEP-AUDIT-PASS",
            category: "dependencies",
            name: "Dependency Vulnerability Audit",
            status: "pass",
            severity: "info",
            message: `Dependency audit passed with 0 vulnerabilities at or above ${config.auditLevel} severity (Note: audit verifies known vulnerabilities at scan time).`
          });
        }
      } catch {
        results.push({
          id: "DEP-AUDIT-PARSE-ERR",
          category: "dependencies",
          name: "Dependency Vulnerability Audit",
          status: "warn",
          severity: "warning",
          message: "Unable to parse npm audit output."
        });
      }
    }
  } else {
    results.push({
      id: "DEP-AUDIT-OPTIN",
      category: "dependencies",
      name: "Dependency Vulnerability Audit",
      status: "skip",
      severity: "info",
      message: 'Dependency vulnerability audit is disabled by default to prevent external network calls. Set "audit-dependencies: true" to enable.'
    });
  }
  return results;
}

// src/checks/git.ts
async function runGitChecks(context, config) {
  const results = [];
  const inGit = await isGitRepo(context.workingDirectory);
  if (!inGit) {
    if (config.checkUncommitted || config.checkBranch) {
      results.push({
        id: "GIT-NOT-REPO",
        category: "git",
        name: "Git Repository Status",
        status: "warn",
        severity: "warning",
        message: "The working directory is not a Git repository or .git is absent."
      });
    }
    return results;
  }
  if (config.checkUncommitted) {
    const status = await getGitStatus(context.workingDirectory);
    if (!status.isClean) {
      const summary = [
        status.modified.length > 0 ? `${status.modified.length} modified` : null,
        status.untracked.length > 0 ? `${status.untracked.length} untracked` : null
      ].filter(Boolean).join(", ");
      results.push({
        id: "GIT-DIRTY-TREE",
        category: "git",
        name: "Clean Git Working Tree",
        status: "fail",
        severity: "error",
        message: `Working tree has uncommitted changes (${summary}). Release builds must be reproducible from committed revisions.`,
        remediation: "Commit all release artifacts and source modifications, or add untracked build outputs to .gitignore.",
        details: {
          modified: status.modified.slice(0, 10),
          untracked: status.untracked.slice(0, 10)
        }
      });
    } else {
      results.push({
        id: "GIT-CLEAN-TREE",
        category: "git",
        name: "Clean Git Working Tree",
        status: "pass",
        severity: "info",
        message: "Git working tree is completely clean (no uncommitted or untracked changes)."
      });
    }
  }
  if (config.checkBranch) {
    const currentBranch = await getCurrentGitBranch(context.workingDirectory);
    if (currentBranch) {
      const matchesBranch = config.allowedBranches.some((pat) => {
        if (pat.endsWith("*")) {
          return currentBranch.startsWith(pat.slice(0, -1));
        }
        return currentBranch === pat;
      });
      if (matchesBranch) {
        results.push({
          id: "GIT-BRANCH-ALLOWED",
          category: "git",
          name: "Authorized Release Branch",
          status: "pass",
          severity: "info",
          message: `Current branch "${currentBranch}" is authorized for release.`
        });
      } else {
        results.push({
          id: "GIT-BRANCH-UNAUTHORIZED",
          category: "git",
          name: "Authorized Release Branch",
          status: "fail",
          severity: "error",
          message: `Current branch "${currentBranch}" is not in the allowed release branches list (${config.allowedBranches.join(", ")}).`,
          remediation: `Releases should only be triggered from designated branches: ${config.allowedBranches.join(", ")}.`
        });
      }
    }
  }
  return results;
}

// src/checks/checklist.ts
function runChecklistChecks(context, config) {
  const results = [];
  const candidateFiles = config.checklistFile ? [config.checklistFile] : ["RELEASE_CHECKLIST.md", ".github/release-checklist.md", "docs/RELEASE_CHECKLIST.md"];
  const foundFile = candidateFiles.find((f) => context.hasFile(f));
  if (config.checklistFile && !foundFile) {
    results.push({
      id: "CHK-FILE-MISSING",
      category: "checklist",
      name: "Release Checklist File",
      status: "fail",
      severity: "error",
      filePath: config.checklistFile,
      message: `Configured release checklist file "${config.checklistFile}" was not found.`,
      remediation: `Create the "${config.checklistFile}" markdown file with required release task items.`
    });
    return results;
  }
  const completed = [];
  const uncompleted = [];
  if (foundFile) {
    const content = context.readFile(foundFile);
    if (content !== null) {
      const taskRegex = /^[ \t]*-[ \t]*\[([ xX])\][ \t]*(.+)$/gm;
      let match;
      while ((match = taskRegex.exec(content)) !== null) {
        const isChecked = (match[1] ?? "").toLowerCase() === "x";
        const taskText = (match[2] ?? "").trim();
        const loc = getLocationFromIndex(content, match.index);
        if (isChecked) {
          completed.push(taskText);
        } else {
          uncompleted.push({ task: taskText, line: loc.line });
        }
      }
      const totalTasks = completed.length + uncompleted.length;
      if (totalTasks === 0) {
        results.push({
          id: "CHK-EMPTY",
          category: "checklist",
          name: "Release Checklist Verification",
          status: "warn",
          severity: "warning",
          filePath: foundFile,
          message: `Checklist file "${foundFile}" does not contain any Markdown task items (- [ ] / - [x]).`,
          remediation: "Add markdown task items to track release verification steps."
        });
      } else if (uncompleted.length > 0 && config.requireAllCompleted) {
        const pendingList = uncompleted.map((u) => `Line ${u.line}: ${u.task}`).join("; ");
        results.push({
          id: "CHK-PENDING-TASKS",
          category: "checklist",
          name: "Incomplete Release Checklist",
          status: "fail",
          severity: "error",
          filePath: foundFile,
          message: `${uncompleted.length} of ${totalTasks} release checklist tasks are not completed in "${foundFile}". Pending tasks: ${pendingList}`,
          remediation: `Review "${foundFile}" and complete all remaining release checklist items before proceeding.`,
          details: {
            totalTasks,
            completedCount: completed.length,
            pendingTasks: uncompleted
          }
        });
      } else {
        results.push({
          id: "CHK-ALL-COMPLETED",
          category: "checklist",
          name: "Release Checklist Verification",
          status: "pass",
          severity: "info",
          filePath: foundFile,
          message: `All ${totalTasks} release checklist items in "${foundFile}" are marked complete.`
        });
      }
    }
  }
  if (config.requiredItems.length > 0) {
    for (const item of config.requiredItems) {
      const id = `CHK-REQ-ITEM-${item.replace(/[^a-zA-Z0-9]/g, "_")}`;
      const name = `Required Checklist Item: ${item}`;
      if (!foundFile) {
        results.push({
          id,
          category: "checklist",
          name,
          status: "fail",
          severity: "error",
          message: `Required checklist item "${item}" could not be verified because no release checklist file was found.`,
          remediation: `Create a RELEASE_CHECKLIST.md file containing a completed task item for "${item}".`
        });
        continue;
      }
      const normalizedItem = item.toLowerCase();
      const isCompleted = completed.some((t) => t.toLowerCase().includes(normalizedItem));
      if (isCompleted) {
        results.push({
          id,
          category: "checklist",
          name,
          status: "pass",
          severity: "info",
          filePath: foundFile,
          message: `Required release checklist item "${item}" is marked complete in "${foundFile}".`
        });
        continue;
      }
      const matchedUncompleted = uncompleted.find(
        (u) => u.task.toLowerCase().includes(normalizedItem)
      );
      if (matchedUncompleted) {
        results.push({
          id,
          category: "checklist",
          name,
          status: "fail",
          severity: "error",
          filePath: foundFile,
          line: matchedUncompleted.line,
          message: `Required checklist item "${item}" is present on line ${matchedUncompleted.line} of "${foundFile}" but is not marked complete.`,
          remediation: `Complete the "${item}" item (- [x]) in "${foundFile}".`
        });
        continue;
      }
      results.push({
        id,
        category: "checklist",
        name,
        status: "fail",
        severity: "error",
        filePath: foundFile,
        message: `Required checklist item "${item}" was not found in "${foundFile}".`,
        remediation: `Add and complete a task item matching "${item}" in "${foundFile}".`
      });
    }
  }
  return results;
}

// src/checks/mobile/ios.ts
var IOS_EXCLUDED_PATH_REGEX = /(?:^|\/)(?:Pods|build|DerivedData|\.build|Tests|UnitTests|UITests)\//i;
var PLACEHOLDER_REGEX = /\b(?:TODO|FIXME|TBD|CHANGEME|REPLACE_ME|PLACEHOLDER)\b/i;
function isExcludedIosPath(relPath) {
  return IOS_EXCLUDED_PATH_REGEX.test(relPath);
}
function findInfoPlistPath(context, configuredPath) {
  if (configuredPath) {
    return context.hasFile(configuredPath) ? configuredPath : void 0;
  }
  const candidates = context.files.map((f) => f.relativePath).filter((p) => !isExcludedIosPath(p) && (p === "Info.plist" || p.endsWith("/Info.plist")));
  if (candidates.length === 0) return void 0;
  const flutterPreferred = candidates.find((p) => p === "ios/Runner/Info.plist");
  if (flutterPreferred) return flutterPreferred;
  const iosDirPreferred = candidates.find((p) => p.startsWith("ios/"));
  return iosDirPreferred ?? candidates[0];
}
function getPlistStringValue(content, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`<key>\\s*${escaped}\\s*</key>\\s*<string>([\\s\\S]*?)</string>`);
  const match = regex.exec(content);
  return match?.[1]?.trim();
}
function hasIosMarkers(context, configuredPath) {
  if (configuredPath) return true;
  return context.files.some((f) => {
    const p = f.relativePath;
    if (isExcludedIosPath(p)) return false;
    return p === "Info.plist" || p.endsWith("/Info.plist") || p.endsWith("/PrivacyInfo.xcprivacy") || p === "PrivacyInfo.xcprivacy" || p.endsWith(".entitlements") || p.includes(".xcodeproj/") || p === "Podfile" || p.endsWith("/Podfile");
  });
}
function isAttSdkReferenced(context) {
  const attRegex = /\b(?:ATTrackingManager|app_tracking_transparency|expo-tracking-transparency)\b/;
  for (const file of context.files) {
    const p = file.relativePath;
    if (isExcludedIosPath(p) || p.startsWith("node_modules/") || p.startsWith("tests/") || p.startsWith("test/")) {
      continue;
    }
    const isRelevant = p === "pubspec.yaml" || p === "package.json" || p.endsWith("/package.json") || p.endsWith("Podfile") || file.extension === ".swift" || file.extension === ".m" || file.extension === ".mm" || file.extension === ".dart" || file.extension === ".ts" || file.extension === ".tsx" || file.extension === ".js" || file.extension === ".jsx";
    if (!isRelevant) continue;
    const content = context.readFile(p);
    if (content && attRegex.test(content)) {
      return true;
    }
  }
  return false;
}
function runIosChecks(context, config) {
  if (!config.enabled || !hasIosMarkers(context, config.infoPlistPath)) {
    return { results: [], meta: { detected: false } };
  }
  const results = [];
  const meta = { detected: true };
  const infoPlistPath = findInfoPlistPath(context, config.infoPlistPath);
  if (!infoPlistPath) {
    results.push({
      id: "MOB-IOS-INFO-PLIST",
      category: "mobile",
      name: "iOS Info.plist Presence",
      status: "fail",
      severity: "error",
      filePath: config.infoPlistPath || "ios/Runner/Info.plist",
      message: config.infoPlistPath ? `Configured iOS Info.plist was not found at "${config.infoPlistPath}".` : "iOS project files detected, but Info.plist was not found.",
      remediation: "Add or restore Info.plist for your iOS app target."
    });
  } else {
    const plistContent = context.readFile(infoPlistPath);
    if (!plistContent || plistContent.trim().length === 0) {
      results.push({
        id: "MOB-IOS-INFO-PLIST",
        category: "mobile",
        name: "iOS Info.plist Content",
        status: "fail",
        severity: "error",
        filePath: infoPlistPath,
        message: `iOS Info.plist at "${infoPlistPath}" is empty or unreadable.`,
        remediation: "Ensure Info.plist contains valid XML property list metadata."
      });
    } else {
      const shortVersion = getPlistStringValue(plistContent, "CFBundleShortVersionString");
      const bundleVersion = getPlistStringValue(plistContent, "CFBundleVersion");
      const bundleId = getPlistStringValue(plistContent, "CFBundleIdentifier");
      if (shortVersion && !shortVersion.includes("$(")) {
        meta.version = shortVersion;
      }
      if (bundleVersion && !bundleVersion.includes("$(")) {
        meta.buildNumber = bundleVersion;
      }
      if (bundleId && !bundleId.includes("$(")) {
        meta.bundleId = bundleId;
      }
      if (!shortVersion || !bundleVersion) {
        const missingKeys = [
          !shortVersion ? "CFBundleShortVersionString" : null,
          !bundleVersion ? "CFBundleVersion" : null
        ].filter(Boolean);
        results.push({
          id: "MOB-IOS-VERSION",
          category: "mobile",
          name: "iOS Version & Build Keys",
          status: "fail",
          severity: "error",
          filePath: infoPlistPath,
          message: `Missing required version keys in "${infoPlistPath}": ${missingKeys.join(", ")}.`,
          remediation: "Define CFBundleShortVersionString and CFBundleVersion in Info.plist before App Store submission."
        });
      } else {
        results.push({
          id: "MOB-IOS-VERSION",
          category: "mobile",
          name: "iOS Version & Build Keys",
          status: "pass",
          severity: "info",
          filePath: infoPlistPath,
          message: `iOS version metadata present (${shortVersion} / build ${bundleVersion}).`
        });
      }
      if (config.requireUsageDescriptions) {
        const usageRegex = /<key>\s*(NS[A-Za-z0-9]+UsageDescription)\s*<\/key>\s*<string>([\s\S]*?)<\/string>/g;
        let match;
        let checkedCount = 0;
        let hasUsageIssue = false;
        while ((match = usageRegex.exec(plistContent)) !== null) {
          checkedCount++;
          const keyName = match[1] ?? "NSUsageDescription";
          const descText = (match[2] ?? "").trim();
          const loc = getLocationFromIndex(plistContent, match.index);
          if (descText.length < 8 || PLACEHOLDER_REGEX.test(descText)) {
            hasUsageIssue = true;
            results.push({
              id: `MOB-IOS-USAGE-DESC-${keyName}`,
              category: "mobile",
              name: `iOS Usage Description: ${keyName}`,
              status: "fail",
              severity: "error",
              filePath: infoPlistPath,
              line: loc.line,
              column: loc.column,
              message: `Usage description for "${keyName}" in "${infoPlistPath}" is empty, trivial, or contains a placeholder.`,
              remediation: `Provide a clear, user-facing explanation in "${keyName}" describing why your app needs this permission (App Store Guideline 5.1.1).`
            });
          }
        }
        if (checkedCount > 0 && !hasUsageIssue) {
          results.push({
            id: "MOB-IOS-USAGE-DESC",
            category: "mobile",
            name: "iOS Purpose Strings",
            status: "pass",
            severity: "info",
            filePath: infoPlistPath,
            message: `Validated ${checkedCount} iOS NS*UsageDescription string(s) in "${infoPlistPath}".`
          });
        }
        if (isAttSdkReferenced(context)) {
          const attDesc = getPlistStringValue(plistContent, "NSUserTrackingUsageDescription");
          if (!attDesc || attDesc.length < 8 || PLACEHOLDER_REGEX.test(attDesc)) {
            results.push({
              id: "MOB-IOS-ATT-DESC",
              category: "mobile",
              name: "iOS App Tracking Transparency String",
              status: "fail",
              severity: "error",
              filePath: infoPlistPath,
              message: "App Tracking Transparency SDK usage detected, but NSUserTrackingUsageDescription is missing or invalid in Info.plist.",
              remediation: "Add a valid NSUserTrackingUsageDescription key to Info.plist explaining why tracking permission is requested."
            });
          }
        }
      }
      if (config.disallowArbitraryLoads) {
        const atsRegex = /<key>\s*NSAllowsArbitraryLoads\s*<\/key>\s*<true\s*\/>/i;
        const atsMatch = atsRegex.exec(plistContent);
        if (atsMatch) {
          const loc = getLocationFromIndex(plistContent, atsMatch.index);
          results.push({
            id: "MOB-IOS-ATS",
            category: "mobile",
            name: "iOS App Transport Security",
            status: "fail",
            severity: "error",
            filePath: infoPlistPath,
            line: loc.line,
            column: loc.column,
            message: `NSAllowsArbitraryLoads is enabled (<true/>) in "${infoPlistPath}" on line ${loc.line}.`,
            remediation: "Remove NSAllowsArbitraryLoads or restrict exceptions to specific domains via NSExceptionDomains."
          });
        } else {
          results.push({
            id: "MOB-IOS-ATS",
            category: "mobile",
            name: "iOS App Transport Security",
            status: "pass",
            severity: "info",
            filePath: infoPlistPath,
            message: "NSAllowsArbitraryLoads is not enabled in Info.plist."
          });
        }
      }
      if (config.requireNonExemptEncryptionFlag) {
        const hasEncryptionKey = /<key>\s*ITSAppUsesNonExemptEncryption\s*<\/key>/.test(
          plistContent
        );
        if (!hasEncryptionKey) {
          results.push({
            id: "MOB-IOS-ENCRYPTION",
            category: "mobile",
            name: "iOS Export Compliance Key",
            status: "fail",
            severity: "warning",
            filePath: infoPlistPath,
            message: `ITSAppUsesNonExemptEncryption key is not set in "${infoPlistPath}".`,
            remediation: "Declare ITSAppUsesNonExemptEncryption (<false/> or <true/>) in Info.plist to streamline App Store Connect export compliance."
          });
        } else {
          results.push({
            id: "MOB-IOS-ENCRYPTION",
            category: "mobile",
            name: "iOS Export Compliance Key",
            status: "pass",
            severity: "info",
            filePath: infoPlistPath,
            message: "ITSAppUsesNonExemptEncryption is declared in Info.plist."
          });
        }
      }
    }
  }
  if (config.requirePrivacyManifest) {
    const privacyCandidates = context.files.map((f) => f.relativePath).filter(
      (p) => !isExcludedIosPath(p) && (p === "PrivacyInfo.xcprivacy" || p.endsWith("/PrivacyInfo.xcprivacy"))
    );
    const privacyPath = privacyCandidates.find((p) => p.startsWith("ios/")) ?? privacyCandidates[0];
    if (!privacyPath) {
      results.push({
        id: "MOB-IOS-PRIVACY-MANIFEST",
        category: "mobile",
        name: "iOS Privacy Manifest Presence",
        status: "fail",
        severity: "error",
        filePath: "ios/Runner/PrivacyInfo.xcprivacy",
        message: "No PrivacyInfo.xcprivacy manifest found in the iOS project.",
        remediation: "Add a valid PrivacyInfo.xcprivacy manifest declaring required-reason APIs and collected data types."
      });
    } else {
      const privacyContent = context.readFile(privacyPath);
      if (!privacyContent || !privacyContent.includes("<plist") && !privacyContent.includes("NSPrivacy")) {
        results.push({
          id: "MOB-IOS-PRIVACY-MANIFEST",
          category: "mobile",
          name: "iOS Privacy Manifest Content",
          status: "fail",
          severity: "error",
          filePath: privacyPath,
          message: `Privacy manifest "${privacyPath}" is empty or does not contain valid plist/privacy declarations.`,
          remediation: "Populate PrivacyInfo.xcprivacy with valid Apple privacy manifest XML."
        });
      } else {
        results.push({
          id: "MOB-IOS-PRIVACY-MANIFEST",
          category: "mobile",
          name: "iOS Privacy Manifest Presence",
          status: "pass",
          severity: "info",
          filePath: privacyPath,
          message: `iOS Privacy Manifest found at "${privacyPath}".`
        });
      }
    }
  }
  const entitlementFiles = context.files.map((f) => f.relativePath).filter((p) => !isExcludedIosPath(p) && p.endsWith(".entitlements"));
  if (entitlementFiles.length > 0) {
    let hasEntitlementFailure = false;
    const allowedSet = config.allowedEntitlements ? new Set(config.allowedEntitlements) : null;
    for (const entFile of entitlementFiles) {
      const entContent = context.readFile(entFile);
      if (!entContent) continue;
      const apsDevMatch = /<key>\s*aps-environment\s*<\/key>\s*<string>\s*development\s*<\/string>/i.exec(entContent);
      if (apsDevMatch) {
        const loc = getLocationFromIndex(entContent, apsDevMatch.index);
        results.push({
          id: "MOB-IOS-APS-DEV",
          category: "mobile",
          name: "iOS Push Notification Environment",
          status: "warn",
          severity: "warning",
          filePath: entFile,
          line: loc.line,
          column: loc.column,
          message: `Entitlements file "${entFile}" sets aps-environment to "development" on line ${loc.line}.`,
          remediation: "Ensure release App Store builds sign with production aps-environment (or verify Xcode overrides it during archive)."
        });
      }
      if (allowedSet) {
        const keyRegex = /<key>\s*([^<\s][^<]*?)\s*<\/key>/g;
        let keyMatch;
        while ((keyMatch = keyRegex.exec(entContent)) !== null) {
          const entKey = keyMatch[1]?.trim();
          if (!entKey) continue;
          if (!allowedSet.has(entKey)) {
            hasEntitlementFailure = true;
            const loc = getLocationFromIndex(entContent, keyMatch.index);
            results.push({
              id: `MOB-IOS-UNAPPROVED-ENTITLEMENT-${entKey.replace(/[^a-zA-Z0-9]/g, "_")}`,
              category: "mobile",
              name: `Unapproved iOS Entitlement: ${entKey}`,
              status: "fail",
              severity: "error",
              filePath: entFile,
              line: loc.line,
              column: loc.column,
              message: `Entitlement "${entKey}" in "${entFile}" is not listed in mobile.ios.allowedEntitlements.`,
              remediation: `Remove "${entKey}" from "${entFile}" or add it to mobile.ios.allowedEntitlements after review.`
            });
          }
        }
      }
    }
    if (!hasEntitlementFailure) {
      results.push({
        id: "MOB-IOS-ENTITLEMENTS",
        category: "mobile",
        name: "iOS Entitlements Hygiene",
        status: "pass",
        severity: "info",
        filePath: entitlementFiles[0],
        message: `Validated ${entitlementFiles.length} iOS entitlements file(s).`
      });
    }
  }
  return { results, meta };
}

// src/checks/mobile/android.ts
var ANDROID_EXCLUDED_PATH_REGEX = /(?:^|\/)(?:build|\.gradle|androidTest|test)\//i;
function isExcludedAndroidPath(relPath) {
  return ANDROID_EXCLUDED_PATH_REGEX.test(relPath);
}
function maskPreservingNewlines(match) {
  return match.replace(/[^\n]/g, " ");
}
function stripXmlComments(content) {
  return content.replace(/<!--[\s\S]*?-->/g, maskPreservingNewlines);
}
function stripGradleComments(content) {
  return content.replace(/\/\*[\s\S]*?\*\//g, maskPreservingNewlines).replace(/(^|[\s;])\/\/[^\n]*/gm, (_m, prefix) => prefix);
}
function findManifestPath(context, configuredPath) {
  if (configuredPath) {
    return context.hasFile(configuredPath) ? configuredPath : void 0;
  }
  const preferred = [
    "android/app/src/main/AndroidManifest.xml",
    "app/src/main/AndroidManifest.xml"
  ];
  for (const cand of preferred) {
    if (context.hasFile(cand)) return cand;
  }
  return context.files.map((f) => f.relativePath).find((p) => !isExcludedAndroidPath(p) && p.endsWith("src/main/AndroidManifest.xml"));
}
function findGradlePath(context, configuredPath) {
  if (configuredPath) {
    return context.hasFile(configuredPath) ? configuredPath : void 0;
  }
  const preferred = [
    "android/app/build.gradle.kts",
    "android/app/build.gradle",
    "app/build.gradle.kts",
    "app/build.gradle"
  ];
  for (const cand of preferred) {
    if (context.hasFile(cand)) return cand;
  }
  return void 0;
}
function runAndroidChecks(context, config) {
  if (!config.enabled) {
    return { results: [], meta: { detected: false } };
  }
  const manifestPath = findManifestPath(context, config.manifestPath);
  const gradlePath = findGradlePath(context, config.gradlePath);
  if (!manifestPath && !gradlePath && !config.manifestPath && !config.gradlePath) {
    return { results: [], meta: { detected: false } };
  }
  const results = [];
  const meta = { detected: true };
  if (config.manifestPath && !manifestPath) {
    results.push({
      id: "MOB-ANDROID-MANIFEST-MISSING",
      category: "mobile",
      name: "AndroidManifest.xml Presence",
      status: "fail",
      severity: "error",
      filePath: config.manifestPath,
      message: `Configured AndroidManifest.xml was not found at "${config.manifestPath}".`,
      remediation: "Check mobile.android.manifestPath or restore AndroidManifest.xml."
    });
  }
  if (config.gradlePath && !gradlePath) {
    results.push({
      id: "MOB-ANDROID-GRADLE-MISSING",
      category: "mobile",
      name: "Android App Gradle File Presence",
      status: "fail",
      severity: "error",
      filePath: config.gradlePath,
      message: `Configured Android build.gradle file was not found at "${config.gradlePath}".`,
      remediation: "Check mobile.android.gradlePath or restore the app-level build.gradle(.kts)."
    });
  }
  if (manifestPath) {
    const rawManifest = context.readFile(manifestPath);
    if (!rawManifest) {
      results.push({
        id: "MOB-ANDROID-MANIFEST-READ",
        category: "mobile",
        name: "AndroidManifest.xml Readability",
        status: "fail",
        severity: "error",
        filePath: manifestPath,
        message: `Unable to read AndroidManifest.xml at "${manifestPath}".`,
        remediation: "Ensure AndroidManifest.xml is readable UTF-8 XML."
      });
    } else {
      const manifest = stripXmlComments(rawManifest);
      if (config.disallowDebuggable) {
        const dbgMatch = /android:debuggable\s*=\s*["']true["']/i.exec(manifest);
        if (dbgMatch) {
          const loc = getLocationFromIndex(rawManifest, dbgMatch.index);
          results.push({
            id: "MOB-ANDROID-DEBUGGABLE",
            category: "mobile",
            name: "Android Debuggable Flag",
            status: "fail",
            severity: "error",
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `android:debuggable="true" is set in "${manifestPath}" on line ${loc.line}.`,
            remediation: 'Remove android:debuggable="true" from AndroidManifest.xml; Google Play rejects debuggable release builds.'
          });
        } else {
          results.push({
            id: "MOB-ANDROID-DEBUGGABLE",
            category: "mobile",
            name: "Android Debuggable Flag",
            status: "pass",
            severity: "info",
            filePath: manifestPath,
            message: 'android:debuggable="true" is not set in AndroidManifest.xml.'
          });
        }
      }
      if (config.disallowCleartextTraffic) {
        const clearMatch = /android:usesCleartextTraffic\s*=\s*["']true["']/i.exec(manifest);
        if (clearMatch) {
          const loc = getLocationFromIndex(rawManifest, clearMatch.index);
          results.push({
            id: "MOB-ANDROID-CLEARTEXT",
            category: "mobile",
            name: "Android Cleartext Network Traffic",
            status: "fail",
            severity: "error",
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `android:usesCleartextTraffic="true" is enabled in "${manifestPath}" on line ${loc.line}.`,
            remediation: 'Remove android:usesCleartextTraffic="true" or enforce HTTPS via network_security_config.xml.'
          });
        } else {
          results.push({
            id: "MOB-ANDROID-CLEARTEXT",
            category: "mobile",
            name: "Android Cleartext Network Traffic",
            status: "pass",
            severity: "info",
            filePath: manifestPath,
            message: 'android:usesCleartextTraffic="true" is not set in AndroidManifest.xml.'
          });
        }
      }
      if (config.disallowAllowBackup) {
        const backupMatch = /android:allowBackup\s*=\s*["']true["']/i.exec(manifest);
        if (backupMatch) {
          const loc = getLocationFromIndex(rawManifest, backupMatch.index);
          results.push({
            id: "MOB-ANDROID-BACKUP",
            category: "mobile",
            name: "Android Auto Backup Setting",
            status: "warn",
            severity: "warning",
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `android:allowBackup="true" is set in "${manifestPath}" on line ${loc.line}.`,
            remediation: 'Set android:allowBackup="false" or configure dataExtractionRules to protect sensitive local storage.'
          });
        }
      }
      const permRegex = /<uses-permission(?:-sdk-23)?\b[^>]*\bandroid:name\s*=\s*["']([^"']+)["'][^>]*>/g;
      const forbiddenSet = new Set(config.forbiddenPermissions);
      const allowedSet = config.allowedPermissions ? new Set(config.allowedPermissions) : null;
      let permMatch;
      let permCount = 0;
      let hasPermFailure = false;
      while ((permMatch = permRegex.exec(manifest)) !== null) {
        const permName = permMatch[1]?.trim();
        if (!permName) continue;
        permCount++;
        const loc = getLocationFromIndex(rawManifest, permMatch.index);
        if (forbiddenSet.has(permName)) {
          hasPermFailure = true;
          results.push({
            id: `MOB-ANDROID-FORBIDDEN-PERM-${permName.replace(/[^a-zA-Z0-9]/g, "_")}`,
            category: "mobile",
            name: `Forbidden Android Permission: ${permName}`,
            status: "fail",
            severity: "error",
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `Forbidden or high-risk permission "${permName}" declared in "${manifestPath}" on line ${loc.line}.`,
            remediation: `Remove "${permName}" unless Google Play policy review explicitly requires and approves it.`
          });
          continue;
        }
        if (allowedSet && !allowedSet.has(permName)) {
          hasPermFailure = true;
          results.push({
            id: `MOB-ANDROID-UNAPPROVED-PERM-${permName.replace(/[^a-zA-Z0-9]/g, "_")}`,
            category: "mobile",
            name: `Unapproved Android Permission: ${permName}`,
            status: "fail",
            severity: "error",
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `Permission "${permName}" in "${manifestPath}" on line ${loc.line} is not in mobile.android.allowedPermissions.`,
            remediation: `Remove "${permName}" or add it to mobile.android.allowedPermissions after review.`
          });
        }
      }
      if (!hasPermFailure) {
        results.push({
          id: "MOB-ANDROID-PERMISSIONS",
          category: "mobile",
          name: "Android Manifest Permissions",
          status: "pass",
          severity: "info",
          filePath: manifestPath,
          message: `Validated ${permCount} Android permission declaration(s) in "${manifestPath}".`
        });
      }
    }
  }
  if (gradlePath) {
    const rawGradle = context.readFile(gradlePath);
    if (rawGradle) {
      const gradle = stripGradleComments(rawGradle);
      const isLibrary = /com\.android\.library/.test(gradle);
      const verNameMatch = /\bversionName\s*(?:=|\s)\s*["']([^"']+)["']/.exec(gradle);
      if (verNameMatch?.[1] && !verNameMatch[1].includes("$")) {
        meta.versionName = verNameMatch[1].trim();
      }
      const verCodeMatch = /\bversionCode\s*(?:=|\s)\s*(\d+)\b/.exec(gradle);
      if (verCodeMatch?.[1]) {
        meta.versionCode = verCodeMatch[1];
      }
      const targetMatch = /\btargetSdk(?:Version)?\s*(?:=|\s)\s*([^\s/\n]+)/.exec(gradle);
      if (targetMatch?.[1]) {
        const rawTarget = targetMatch[1].trim();
        if (/^\d+$/.test(rawTarget)) {
          const targetNum = Number(rawTarget);
          const loc = getLocationFromIndex(rawGradle, targetMatch.index);
          if (targetNum < config.minTargetSdk) {
            results.push({
              id: "MOB-ANDROID-TARGET-SDK",
              category: "mobile",
              name: "Android Target SDK Version",
              status: "fail",
              severity: "error",
              filePath: gradlePath,
              line: loc.line,
              column: loc.column,
              message: `Android targetSdk (${targetNum}) in "${gradlePath}" is below required minimum ${config.minTargetSdk}.`,
              remediation: `Update targetSdk to at least ${config.minTargetSdk} to satisfy Google Play target API requirements.`
            });
          } else {
            results.push({
              id: "MOB-ANDROID-TARGET-SDK",
              category: "mobile",
              name: "Android Target SDK Version",
              status: "pass",
              severity: "info",
              filePath: gradlePath,
              message: `Android targetSdk (${targetNum}) meets minimum ${config.minTargetSdk}.`
            });
          }
        } else {
          results.push({
            id: "MOB-ANDROID-TARGET-SDK",
            category: "mobile",
            name: "Android Target SDK Version",
            status: "pass",
            severity: "info",
            filePath: gradlePath,
            message: `Android targetSdk uses managed reference "${rawTarget}".`
          });
        }
      }
      if (config.minSdk !== void 0) {
        const minMatch = /\bminSdk(?:Version)?\s*(?:=|\s)\s*([^\s/\n]+)/.exec(gradle);
        if (minMatch?.[1] && /^\d+$/.test(minMatch[1].trim())) {
          const minNum = Number(minMatch[1].trim());
          const loc = getLocationFromIndex(rawGradle, minMatch.index);
          if (minNum < config.minSdk) {
            results.push({
              id: "MOB-ANDROID-MIN-SDK",
              category: "mobile",
              name: "Android Min SDK Version",
              status: "fail",
              severity: "error",
              filePath: gradlePath,
              line: loc.line,
              column: loc.column,
              message: `Android minSdk (${minNum}) in "${gradlePath}" is below configured minimum ${config.minSdk}.`,
              remediation: `Raise minSdk to at least ${config.minSdk} in "${gradlePath}".`
            });
          } else {
            results.push({
              id: "MOB-ANDROID-MIN-SDK",
              category: "mobile",
              name: "Android Min SDK Version",
              status: "pass",
              severity: "info",
              filePath: gradlePath,
              message: `Android minSdk (${minNum}) meets configured minimum ${config.minSdk}.`
            });
          }
        }
      }
      if (!isLibrary) {
        const appIdMatch = /\bapplicationId\s*(?:=|\s)\s*["']([^"']+)["']/.exec(gradle);
        if (!appIdMatch?.[1]) {
          results.push({
            id: "MOB-ANDROID-APP-ID",
            category: "mobile",
            name: "Android Application ID",
            status: "fail",
            severity: "error",
            filePath: gradlePath,
            message: `Missing applicationId in "${gradlePath}".`,
            remediation: "Declare a production applicationId in defaultConfig."
          });
        } else {
          const appId = appIdMatch[1].trim();
          meta.applicationId = appId;
          const loc = getLocationFromIndex(rawGradle, appIdMatch.index);
          if (appId.startsWith("com.example.")) {
            results.push({
              id: "MOB-ANDROID-APP-ID",
              category: "mobile",
              name: "Android Application ID",
              status: "fail",
              severity: "error",
              filePath: gradlePath,
              line: loc.line,
              column: loc.column,
              message: `Placeholder applicationId "${appId}" detected in "${gradlePath}" on line ${loc.line}.`,
              remediation: "Replace the com.example.* placeholder with your production reverse-domain applicationId."
            });
          } else {
            results.push({
              id: "MOB-ANDROID-APP-ID",
              category: "mobile",
              name: "Android Application ID",
              status: "pass",
              severity: "info",
              filePath: gradlePath,
              message: `Android applicationId "${appId}" is configured.`
            });
          }
        }
      }
      if (config.disallowHardcodedSigningSecrets) {
        const signingRegex = /\b(storePassword|keyPassword)\s*(?:=|\s)\s*["']([^"']+)["']/g;
        let sigMatch;
        let hasSigningIssue = false;
        while ((sigMatch = signingRegex.exec(gradle)) !== null) {
          const field = sigMatch[1] ?? "storePassword";
          const value = (sigMatch[2] ?? "").trim();
          if (value.length === 0) continue;
          hasSigningIssue = true;
          const loc = getLocationFromIndex(rawGradle, sigMatch.index);
          results.push({
            id: "MOB-ANDROID-SIGNING-SECRET",
            category: "mobile",
            name: "Android Signing Credential Hygiene",
            status: "fail",
            severity: "error",
            filePath: gradlePath,
            line: loc.line,
            column: loc.column,
            message: `Hardcoded "${field}" literal detected in "${gradlePath}" on line ${loc.line}.`,
            remediation: "Load Android signing passwords from environment variables or an untracked key.properties file instead of committing literals."
          });
        }
        if (!hasSigningIssue) {
          results.push({
            id: "MOB-ANDROID-SIGNING-SECRET",
            category: "mobile",
            name: "Android Signing Credential Hygiene",
            status: "pass",
            severity: "info",
            filePath: gradlePath,
            message: "No hardcoded signing passwords detected in Gradle configuration."
          });
        }
      }
    }
  }
  return { results, meta };
}

// src/checks/mobile/cross-platform.ts
import { parse as parseYaml2 } from "yaml";
var SEMVER_CORE_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
var FLUTTER_VERSION_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+(\d+))?$/;
var HYGIENE_SCAN_EXTENSIONS = /* @__PURE__ */ new Set([
  ".dart",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".swift",
  ".m",
  ".kt",
  ".java",
  ".plist",
  ".xml",
  ".json",
  ".yaml",
  ".yml"
]);
var LOCKFILE_NAMES = /* @__PURE__ */ new Set([
  "package-lock.json",
  "pubspec.lock",
  "yarn.lock",
  "pnpm-lock.yaml",
  "Podfile.lock"
]);
function runCrossPlatformChecks(context, config, platforms, iosMeta, androidMeta) {
  const results = [];
  const meta = {
    flutterDetected: false,
    expoDetected: false
  };
  const versionSources = [];
  const platformSet = new Set(platforms);
  if (platformSet.has("flutter") && config.checkFlutterPubspec && context.hasFile("pubspec.yaml")) {
    meta.flutterDetected = true;
    const rawPubspec = context.readFile("pubspec.yaml");
    if (!rawPubspec) {
      results.push({
        id: "MOB-FLUTTER-PUBSPEC",
        category: "mobile",
        name: "Flutter pubspec.yaml",
        status: "fail",
        severity: "error",
        filePath: "pubspec.yaml",
        message: "Failed to read pubspec.yaml.",
        remediation: "Ensure pubspec.yaml exists and is valid YAML."
      });
    } else {
      let pubspec = null;
      try {
        const parsed = parseYaml2(rawPubspec);
        pubspec = parsed && typeof parsed === "object" ? parsed : null;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        results.push({
          id: "MOB-FLUTTER-PUBSPEC",
          category: "mobile",
          name: "Flutter pubspec.yaml Syntax",
          status: "fail",
          severity: "error",
          filePath: "pubspec.yaml",
          message: `Invalid YAML in pubspec.yaml: ${msg}`,
          remediation: "Fix YAML syntax errors in pubspec.yaml."
        });
      }
      if (pubspec) {
        const versionStr = typeof pubspec.version === "string" ? pubspec.version.trim() : "";
        const verMatch = FLUTTER_VERSION_REGEX.exec(versionStr);
        if (!versionStr || !verMatch) {
          results.push({
            id: "MOB-FLUTTER-VERSION",
            category: "mobile",
            name: "Flutter App Version",
            status: "fail",
            severity: "error",
            filePath: "pubspec.yaml",
            message: versionStr ? `pubspec.yaml version "${versionStr}" is not valid X.Y.Z[+build] format.` : 'Missing "version" field in pubspec.yaml.',
            remediation: "Set pubspec.yaml version using semantic version + build (e.g. 1.2.3+4)."
          });
        } else {
          const baseVersion = versionStr.split("+")[0] ?? versionStr;
          meta.appVersion = baseVersion;
          versionSources.push({ source: "pubspec.yaml", version: baseVersion });
          if (!verMatch[4]) {
            results.push({
              id: "MOB-FLUTTER-VERSION",
              category: "mobile",
              name: "Flutter App Version & Build Number",
              status: "warn",
              severity: "warning",
              filePath: "pubspec.yaml",
              message: `pubspec.yaml version "${versionStr}" is missing a "+<buildNumber>" suffix (e.g. "${versionStr}+1").`,
              remediation: "Include a build number suffix (+N) in pubspec.yaml so iOS CFBundleVersion and Android versionCode increment cleanly."
            });
          } else {
            results.push({
              id: "MOB-FLUTTER-VERSION",
              category: "mobile",
              name: "Flutter App Version & Build Number",
              status: "pass",
              severity: "info",
              filePath: "pubspec.yaml",
              message: `Flutter version "${versionStr}" is valid.`
            });
          }
        }
        if (typeof pubspec.description === "string" && pubspec.description.trim() === "A new Flutter project.") {
          results.push({
            id: "MOB-FLUTTER-DESC",
            category: "mobile",
            name: "Flutter Package Description",
            status: "warn",
            severity: "warning",
            filePath: "pubspec.yaml",
            message: 'pubspec.yaml still contains the default "A new Flutter project." description.',
            remediation: "Update description in pubspec.yaml to describe your application."
          });
        }
      }
    }
  }
  if (platformSet.has("expo") && config.checkExpoConfig) {
    const appJson = context.hasFile("app.json") ? context.readJson("app.json") : null;
    const pkgJson = context.hasFile("package.json") ? context.readJson("package.json") : null;
    const pkgDeps = pkgJson && typeof pkgJson.dependencies === "object" && pkgJson.dependencies !== null ? pkgJson.dependencies : {};
    const hasExpoDep = typeof pkgDeps.expo === "string";
    const hasAppConfigFile = context.hasFile("app.config.json") || context.hasFile("app.config.ts") || context.hasFile("app.config.js");
    const expoObj = appJson && typeof appJson.expo === "object" && appJson.expo !== null ? appJson.expo : null;
    if (expoObj || hasAppConfigFile || hasExpoDep) {
      meta.expoDetected = true;
      if (expoObj) {
        const expoName = typeof expoObj.name === "string" ? expoObj.name.trim() : "";
        const expoSlug = typeof expoObj.slug === "string" ? expoObj.slug.trim() : "";
        const expoVersion = typeof expoObj.version === "string" ? expoObj.version.trim() : "";
        if (!expoName || !expoSlug || !SEMVER_CORE_REGEX.test(expoVersion)) {
          results.push({
            id: "MOB-EXPO-META",
            category: "mobile",
            name: "Expo App Metadata",
            status: "fail",
            severity: "error",
            filePath: "app.json",
            message: 'app.json "expo" config must declare non-empty "name", "slug", and SemVer "version".',
            remediation: "Set expo.name, expo.slug, and expo.version (e.g. 1.0.0) in app.json."
          });
        } else {
          if (!meta.appVersion) meta.appVersion = expoVersion;
          versionSources.push({ source: "app.json (expo.version)", version: expoVersion });
          if (typeof pkgJson?.version === "string" && SEMVER_CORE_REGEX.test(pkgJson.version)) {
            versionSources.push({ source: "package.json", version: pkgJson.version });
          }
          results.push({
            id: "MOB-EXPO-META",
            category: "mobile",
            name: "Expo App Metadata",
            status: "pass",
            severity: "info",
            filePath: "app.json",
            message: `Expo app "${expoName}" (${expoSlug}) version ${expoVersion} is valid.`
          });
        }
        const iosObj = typeof expoObj.ios === "object" && expoObj.ios !== null ? expoObj.ios : null;
        const androidObj = typeof expoObj.android === "object" && expoObj.android !== null ? expoObj.android : null;
        const missingIds = [];
        const placeholderIds = [];
        if (platformSet.has("ios")) {
          const bundleId = typeof iosObj?.bundleIdentifier === "string" ? iosObj.bundleIdentifier.trim() : "";
          if (!bundleId) missingIds.push("expo.ios.bundleIdentifier");
          else if (bundleId.startsWith("com.example.")) placeholderIds.push(bundleId);
        }
        if (platformSet.has("android")) {
          const androidPkg = typeof androidObj?.package === "string" ? androidObj.package.trim() : "";
          if (!androidPkg) missingIds.push("expo.android.package");
          else if (androidPkg.startsWith("com.example.")) placeholderIds.push(androidPkg);
        }
        if (missingIds.length > 0 || placeholderIds.length > 0) {
          const parts = [
            missingIds.length > 0 ? `missing: ${missingIds.join(", ")}` : null,
            placeholderIds.length > 0 ? `placeholder: ${placeholderIds.join(", ")}` : null
          ].filter(Boolean);
          results.push({
            id: "MOB-EXPO-IDENTIFIERS",
            category: "mobile",
            name: "Expo Store Bundle Identifiers",
            status: "fail",
            severity: "error",
            filePath: "app.json",
            message: `Expo store identifier issues in app.json (${parts.join("; ")}).`,
            remediation: "Configure production expo.ios.bundleIdentifier and expo.android.package identifiers."
          });
        } else {
          results.push({
            id: "MOB-EXPO-IDENTIFIERS",
            category: "mobile",
            name: "Expo Store Bundle Identifiers",
            status: "pass",
            severity: "info",
            filePath: "app.json",
            message: "Expo iOS/Android bundle identifiers are configured."
          });
        }
        if (platformSet.has("ios")) {
          const hasPrivacyConfig = Boolean(
            iosObj?.privacyManifests && typeof iosObj.privacyManifests === "object"
          );
          const hasPrivacyFile = context.files.some(
            (f) => f.relativePath === "PrivacyInfo.xcprivacy" || f.relativePath.endsWith("/PrivacyInfo.xcprivacy")
          );
          if (!hasPrivacyConfig && !hasPrivacyFile) {
            results.push({
              id: "MOB-EXPO-PRIVACY",
              category: "mobile",
              name: "Expo iOS Privacy Manifest",
              status: "fail",
              severity: "error",
              filePath: "app.json",
              message: "Neither expo.ios.privacyManifests in app.json nor PrivacyInfo.xcprivacy was found.",
              remediation: "Configure expo.ios.privacyManifests in app.json or commit ios/<App>/PrivacyInfo.xcprivacy."
            });
          } else {
            results.push({
              id: "MOB-EXPO-PRIVACY",
              category: "mobile",
              name: "Expo iOS Privacy Manifest",
              status: "pass",
              severity: "info",
              filePath: "app.json",
              message: "Expo iOS privacy manifest configuration detected."
            });
          }
        }
      }
    }
  }
  if (config.checkVersionAlignment) {
    if (iosMeta.version) {
      versionSources.push({ source: "Info.plist", version: iosMeta.version });
    }
    if (androidMeta.versionName) {
      versionSources.push({
        source: "build.gradle (versionName)",
        version: androidMeta.versionName
      });
    }
    if (versionSources.length >= 2) {
      const distinct = new Set(versionSources.map((s) => s.version));
      if (distinct.size > 1) {
        const detailStr = versionSources.map((s) => `${s.source}=${s.version}`).join(", ");
        results.push({
          id: "MOB-VERSION-ALIGN",
          category: "mobile",
          name: "Cross-Platform Version Alignment",
          status: "fail",
          severity: "error",
          message: `App versions do not match across mobile configs (${detailStr}).`,
          remediation: "Align version numbers across pubspec.yaml, app.json, Info.plist, and Android Gradle."
        });
      } else {
        results.push({
          id: "MOB-VERSION-ALIGN",
          category: "mobile",
          name: "Cross-Platform Version Alignment",
          status: "pass",
          severity: "info",
          message: `Version "${versionSources[0]?.version}" is aligned across ${versionSources.length} mobile config sources.`
        });
      }
    }
  }
  const anyDetected = meta.flutterDetected || meta.expoDetected || iosMeta.detected || androidMeta.detected;
  if (config.disallowTestKeysAndLocalEndpoints && anyDetected) {
    const testKeyRegex = /\bpk_test_[0-9a-zA-Z]{24,}\b/g;
    const localUrlRegex = /\bhttp:\/\/(?:localhost|127\.0\.0\.1|10\.0\.2\.2)(?::\d+)?/gi;
    let foundHygieneIssue = false;
    for (const file of context.files) {
      const rel = file.relativePath;
      const baseName = rel.split("/").pop() ?? rel;
      if (LOCKFILE_NAMES.has(baseName) || rel.endsWith(".lock")) continue;
      if (!HYGIENE_SCAN_EXTENSIONS.has(file.extension)) continue;
      if (config.excludePaths.some((pat) => matchesPattern(rel, pat))) continue;
      const content = context.readFile(rel);
      if (!content) continue;
      testKeyRegex.lastIndex = 0;
      let keyMatch;
      while ((keyMatch = testKeyRegex.exec(content)) !== null) {
        foundHygieneIssue = true;
        const loc = getLocationFromIndex(content, keyMatch.index);
        const masked = redactSecret(keyMatch[0]);
        results.push({
          id: "MOB-RELEASE-TEST-KEY",
          category: "mobile",
          name: "Test Billing Key in Mobile Source",
          status: "fail",
          severity: "error",
          filePath: rel,
          line: loc.line,
          column: loc.column,
          message: `Test publishable key (${masked}) detected in "${rel}" on line ${loc.line}.`,
          remediation: "Use environment/build-time configuration for live keys in release builds instead of hardcoding pk_test_ keys."
        });
      }
      localUrlRegex.lastIndex = 0;
      const urlMatch = localUrlRegex.exec(content);
      if (urlMatch) {
        foundHygieneIssue = true;
        const loc = getLocationFromIndex(content, urlMatch.index);
        results.push({
          id: "MOB-RELEASE-LOCAL-URL",
          category: "mobile",
          name: "Hardcoded Local/Emulator Endpoint",
          status: "warn",
          severity: "warning",
          filePath: rel,
          line: loc.line,
          column: loc.column,
          message: `Hardcoded local/emulator HTTP URL "${urlMatch[0]}" found in "${rel}" on line ${loc.line}.`,
          remediation: "Replace hardcoded localhost/127.0.0.1/10.0.2.2 URLs with configurable HTTPS production endpoints."
        });
      }
    }
    if (!foundHygieneIssue) {
      results.push({
        id: "MOB-RELEASE-HYGIENE-PASS",
        category: "mobile",
        name: "Mobile Release Key & Endpoint Hygiene",
        status: "pass",
        severity: "info",
        message: "No hardcoded test billing keys or local/emulator HTTP endpoints were detected."
      });
    }
  }
  return { results, meta };
}

// src/checks/mobile/store-compliance.ts
var STORE_ELIGIBLE_EXTENSIONS = /* @__PURE__ */ new Set([
  ".dart",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".swift",
  ".m",
  ".kt",
  ".java",
  ".plist",
  ".xml",
  ".json",
  ".yaml",
  ".yml",
  ".md"
]);
var STORE_TEST_EXCLUDES = [
  "test/**",
  "tests/**",
  "__tests__/**",
  "integration_test/**",
  "*.test.*",
  "*.spec.*",
  "*.example",
  "*.sample",
  "*.template",
  "node_modules/**",
  "dist/**",
  "build/**",
  ".dart_tool/**",
  "Pods/**"
];
var IAP_SDK_REGEX = /\b(?:purchases_flutter|react-native-purchases|in_app_purchase|react-native-iap|expo-in-app-purchases|com\.android\.billingclient|SKPaymentQueue|RevenueCat)\b|import\s+StoreKit\b/;
var RESTORE_PURCHASES_REGEX = /restorePurchases|restoreCompletedTransactions|AppStore\.sync|restore_purchases|restorePurchase|restore\s+purchases/i;
var SUBSCRIPTION_DISCLOSURE_REGEX = /(?:auto[- ]?renew|cancel\s+anytime|manage\s+subscription|subscription\s+terms|recurring\s+billing|eula)/i;
var PRIVACY_URL_REGEX = /https:\/\/[^\s"'`<>]*privacy[^\s"'`<>]*/i;
var TERMS_URL_REGEX = /https:\/\/[^\s"'`<>]*(?:terms|tos|eula)[^\s"'`<>]*/i;
var SUPPORT_URL_REGEX = /(?:https:\/\/[^\s"'`<>]*(?:support|help|contact)[^\s"'`<>]*|mailto:[^\s"'`<>]+@[^\s"'`<>]+)/i;
var ACCOUNT_DELETION_REGEX = /(?:delete[_-]?account|account[_-]?deletion|delete\s+account)/i;
function getEligibleFiles(context, excludePaths) {
  const result = [];
  const docSafeExcludes = excludePaths.filter(
    (p) => p !== "docs/**" && p !== "README.md" && p !== "CHANGELOG.md"
  );
  const combinedExcludes = [...STORE_TEST_EXCLUDES, ...docSafeExcludes];
  for (const file of context.files) {
    const rel = file.relativePath;
    if (rel.endsWith(".lock") || rel.endsWith("package-lock.json") || rel === "CHANGELOG.md") {
      continue;
    }
    if (!STORE_ELIGIBLE_EXTENSIONS.has(file.extension) && !rel.endsWith("Podfile")) {
      continue;
    }
    if (combinedExcludes.some((pat) => matchesPattern(rel, pat))) {
      continue;
    }
    const content = context.readFile(rel);
    if (content) {
      result.push({ relativePath: rel, content });
    }
  }
  return result;
}
function runStoreComplianceChecks(context, config, excludePaths, projectDetected) {
  const results = [];
  const files = getEligibleFiles(context, excludePaths);
  if (config.requirePrivacyPolicyUrl) {
    const matchFile = files.find((f) => PRIVACY_URL_REGEX.test(f.content));
    results.push(
      matchFile ? {
        id: "MOB-STORE-PRIVACY-URL",
        category: "mobile",
        name: "Privacy Policy URL Presence",
        status: "pass",
        severity: "info",
        filePath: matchFile.relativePath,
        message: `Privacy policy HTTPS URL found in "${matchFile.relativePath}".`
      } : {
        id: "MOB-STORE-PRIVACY-URL",
        category: "mobile",
        name: "Privacy Policy URL Presence",
        status: "fail",
        severity: "error",
        message: "No HTTPS privacy policy URL was found in application or documentation files.",
        remediation: "Add an accessible HTTPS privacy policy link in your app settings/paywall and store metadata."
      }
    );
  }
  if (config.requireTermsUrl) {
    const matchFile = files.find((f) => TERMS_URL_REGEX.test(f.content));
    results.push(
      matchFile ? {
        id: "MOB-STORE-TERMS-URL",
        category: "mobile",
        name: "Terms of Service / EULA URL Presence",
        status: "pass",
        severity: "info",
        filePath: matchFile.relativePath,
        message: `Terms/EULA HTTPS URL found in "${matchFile.relativePath}".`
      } : {
        id: "MOB-STORE-TERMS-URL",
        category: "mobile",
        name: "Terms of Service / EULA URL Presence",
        status: "fail",
        severity: "error",
        message: "No HTTPS Terms of Service / EULA URL was found.",
        remediation: "Add an HTTPS Terms of Service / EULA link (required for auto-renewable App Store subscriptions)."
      }
    );
  }
  if (config.requireSupportUrl) {
    const matchFile = files.find((f) => SUPPORT_URL_REGEX.test(f.content));
    results.push(
      matchFile ? {
        id: "MOB-STORE-SUPPORT-URL",
        category: "mobile",
        name: "Support Contact URL Presence",
        status: "pass",
        severity: "info",
        filePath: matchFile.relativePath,
        message: `Support URL or contact email found in "${matchFile.relativePath}".`
      } : {
        id: "MOB-STORE-SUPPORT-URL",
        category: "mobile",
        name: "Support Contact URL Presence",
        status: "fail",
        severity: "error",
        message: "No HTTPS support URL or support mailto address was found.",
        remediation: "Provide an accessible support URL or contact email in your app/docs."
      }
    );
  }
  if (config.requireAccountDeletionReference) {
    const matchFile = files.find((f) => ACCOUNT_DELETION_REGEX.test(f.content));
    results.push(
      matchFile ? {
        id: "MOB-STORE-ACCOUNT-DELETION",
        category: "mobile",
        name: "Account Deletion Flow Reference",
        status: "pass",
        severity: "info",
        filePath: matchFile.relativePath,
        message: `Account deletion reference found in "${matchFile.relativePath}".`
      } : {
        id: "MOB-STORE-ACCOUNT-DELETION",
        category: "mobile",
        name: "Account Deletion Flow Reference",
        status: "fail",
        severity: "error",
        message: "No in-app or documented account deletion flow/URL reference was found.",
        remediation: "Implement and link an account deletion path (App Store Guideline 5.1.1(v) & Google Play Data Safety)."
      }
    );
  }
  for (const url of config.requiredUrls) {
    const matchFile = files.find((f) => f.content.includes(url));
    const safeId = url.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48);
    results.push(
      matchFile ? {
        id: `MOB-STORE-REQ-URL-${safeId}`,
        category: "mobile",
        name: `Required Store URL: ${url}`,
        status: "pass",
        severity: "info",
        filePath: matchFile.relativePath,
        message: `Required URL "${url}" found in "${matchFile.relativePath}".`
      } : {
        id: `MOB-STORE-REQ-URL-${safeId}`,
        category: "mobile",
        name: `Required Store URL: ${url}`,
        status: "fail",
        severity: "error",
        message: `Required store/legal URL "${url}" was not found in repository files.`,
        remediation: `Ensure "${url}" is referenced in your app UI or store metadata documentation.`
      }
    );
  }
  if (config.checkSubscriptions && projectDetected) {
    const iapFile = files.find((f) => IAP_SDK_REGEX.test(f.content));
    if (!iapFile) {
      results.push({
        id: "MOB-IAP-SKIP",
        category: "mobile",
        name: "In-App Purchase & Subscription Guardrails",
        status: "skip",
        severity: "info",
        message: "No mobile IAP or subscription SDK usage detected; skipping IAP guardrails."
      });
    } else {
      if (config.requireRestorePurchases) {
        const restoreFile = files.find((f) => RESTORE_PURCHASES_REGEX.test(f.content));
        results.push(
          restoreFile ? {
            id: "MOB-IAP-RESTORE",
            category: "mobile",
            name: "Restore Purchases Flow",
            status: "pass",
            severity: "info",
            filePath: restoreFile.relativePath,
            message: `Restore purchases handling detected in "${restoreFile.relativePath}".`
          } : {
            id: "MOB-IAP-RESTORE",
            category: "mobile",
            name: "Restore Purchases Flow",
            status: "fail",
            severity: "error",
            filePath: iapFile.relativePath,
            message: `IAP/subscription SDK detected in "${iapFile.relativePath}", but no restore-purchases flow was found.`,
            remediation: 'Expose a working "Restore Purchases" button calling restorePurchases / StoreKit sync (App Store Guideline 3.1.1).'
          }
        );
      }
      if (config.requireSubscriptionDisclosures) {
        const disclosureFile = files.find((f) => SUBSCRIPTION_DISCLOSURE_REGEX.test(f.content));
        results.push(
          disclosureFile ? {
            id: "MOB-IAP-DISCLOSURE",
            category: "mobile",
            name: "Subscription Terms & Renewal Disclosures",
            status: "pass",
            severity: "info",
            filePath: disclosureFile.relativePath,
            message: `Subscription renewal/cancellation disclosure text detected in "${disclosureFile.relativePath}".`
          } : {
            id: "MOB-IAP-DISCLOSURE",
            category: "mobile",
            name: "Subscription Terms & Renewal Disclosures",
            status: "warn",
            severity: "warning",
            filePath: iapFile.relativePath,
            message: `IAP/subscription SDK detected in "${iapFile.relativePath}", but no auto-renewal or cancellation disclosure wording was found.`,
            remediation: "Include clear auto-renewal, cancellation, and subscription terms disclosures near your purchase UI."
          }
        );
      }
    }
  }
  return results;
}

// src/checks/mobile/index.ts
function runMobileChecks(context, config) {
  if (!config.enabled) {
    return [];
  }
  const results = [];
  const platformSet = new Set(config.platforms);
  const iosRes = platformSet.has("ios") ? runIosChecks(context, config.ios) : { results: [], meta: { detected: false } };
  results.push(...iosRes.results);
  const androidRes = platformSet.has("android") ? runAndroidChecks(context, config.android) : { results: [], meta: { detected: false } };
  results.push(...androidRes.results);
  const crossRes = runCrossPlatformChecks(
    context,
    config.crossPlatform,
    config.platforms,
    iosRes.meta,
    androidRes.meta
  );
  results.push(...crossRes.results);
  const projectDetected = iosRes.meta.detected || androidRes.meta.detected || crossRes.meta.flutterDetected || crossRes.meta.expoDetected;
  const storeResults = runStoreComplianceChecks(
    context,
    config.storeCompliance,
    config.crossPlatform.excludePaths,
    projectDetected
  );
  results.push(...storeResults);
  if (!projectDetected && storeResults.length === 0) {
    results.push({
      id: "MOB-NO-PROJECT",
      category: "mobile",
      name: "Mobile Project Detection",
      status: "warn",
      severity: "warning",
      message: "Mobile compliance checks were enabled, but no iOS, Android, Flutter, or Expo project structure was detected.",
      remediation: "Disable mobile checks (check-mobile: false) for non-mobile repositories, or set working-directory / custom manifest paths."
    });
  }
  return results;
}

// src/checks/custom.ts
function runCustomRules(context, rules) {
  const results = [];
  for (const rule of rules) {
    const exists = context.hasFile(rule.file);
    if (rule.mustExist !== void 0) {
      if (rule.mustExist && !exists) {
        results.push({
          id: rule.id,
          category: "custom",
          name: rule.name,
          status: "fail",
          severity: rule.severity,
          filePath: rule.file,
          message: rule.message || `Custom rule "${rule.name}" failed: file "${rule.file}" must exist.`,
          remediation: `Create or restore "${rule.file}".`
        });
        continue;
      } else if (!rule.mustExist && exists) {
        results.push({
          id: rule.id,
          category: "custom",
          name: rule.name,
          status: "fail",
          severity: rule.severity,
          filePath: rule.file,
          message: rule.message || `Custom rule "${rule.name}" failed: file "${rule.file}" must not exist.`,
          remediation: `Remove "${rule.file}" from the repository.`
        });
        continue;
      }
    }
    if (!exists) {
      continue;
    }
    const content = context.readFile(rule.file);
    if (!content) continue;
    if (rule.pattern) {
      let regex;
      try {
        regex = new RegExp(rule.pattern);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        results.push({
          id: rule.id,
          category: "custom",
          name: rule.name,
          status: "fail",
          severity: "error",
          filePath: rule.file,
          message: `Custom rule "${rule.name}" has invalid regex pattern "/${rule.pattern}/": ${msg}`,
          remediation: `Fix the regular expression syntax in custom rule "${rule.id}".`
        });
        continue;
      }
      if (!regex.test(content)) {
        results.push({
          id: rule.id,
          category: "custom",
          name: rule.name,
          status: "fail",
          severity: rule.severity,
          filePath: rule.file,
          message: rule.message || `Custom rule "${rule.name}" failed: expected pattern "/${rule.pattern}/" not found in "${rule.file}".`,
          remediation: `Update "${rule.file}" to include the required pattern.`
        });
        continue;
      }
    }
    if (rule.forbiddenPattern) {
      let regex;
      try {
        regex = new RegExp(rule.forbiddenPattern);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        results.push({
          id: rule.id,
          category: "custom",
          name: rule.name,
          status: "fail",
          severity: "error",
          filePath: rule.file,
          message: `Custom rule "${rule.name}" has invalid forbiddenPattern "/${rule.forbiddenPattern}/": ${msg}`,
          remediation: `Fix the regular expression syntax in custom rule "${rule.id}".`
        });
        continue;
      }
      const match = regex.exec(content);
      if (match) {
        const loc = getLocationFromIndex(content, match.index);
        results.push({
          id: rule.id,
          category: "custom",
          name: rule.name,
          status: "fail",
          severity: rule.severity,
          filePath: rule.file,
          line: loc.line,
          column: loc.column,
          message: rule.message || `Custom rule "${rule.name}" failed: forbidden pattern "/${rule.forbiddenPattern}/" matched on line ${loc.line}.`,
          remediation: `Remove or replace the forbidden pattern in "${rule.file}".`
        });
        continue;
      }
    }
    results.push({
      id: rule.id,
      category: "custom",
      name: rule.name,
      status: "pass",
      severity: "info",
      filePath: rule.file,
      message: `Custom rule "${rule.name}" passed.`
    });
  }
  return results;
}

// src/core/engine.ts
var ReleaseReadinessEngine = class {
  config;
  constructor(config) {
    this.config = config;
  }
  async evaluate(options) {
    const startTime = Date.now();
    const collector = new FileCollector({
      workingDirectory: this.config.workingDirectory,
      excludePatterns: this.config.secrets.excludePaths,
      maxFileSizeKb: this.config.secrets.maxFileSizeKb
    });
    const context = options?.customContext || collector.createContext();
    const allResults = [];
    allResults.push(...runStructureChecks(context, this.config.structure));
    allResults.push(...runDocumentationChecks(context, this.config.documentation));
    const pkgResults = await runPackageChecks(context, this.config.packageMetadata);
    allResults.push(...pkgResults);
    const scriptResults = await runScriptChecks(context, this.config.scripts);
    allResults.push(...scriptResults);
    const untrackedFiles = this.config.secrets.enabled && !this.config.secrets.includeUntracked ? await getUntrackedGitFiles(context.workingDirectory) : void 0;
    const secretScanner = new SecretScanner(this.config.secrets);
    allResults.push(...secretScanner.scan(context, { untrackedFiles }));
    const depResults = await runDependencyChecks(context, this.config.dependencies);
    allResults.push(...depResults);
    const gitResults = await runGitChecks(context, this.config.git);
    allResults.push(...gitResults);
    allResults.push(...runChecklistChecks(context, this.config.checklist));
    allResults.push(...runMobileChecks(context, this.config.mobile));
    allResults.push(...runCustomRules(context, this.config.customRules));
    const durationMs = Date.now() - startTime;
    const initialCategorySummary = () => ({
      total: 0,
      passed: 0,
      warnings: 0,
      errors: 0,
      skipped: 0
    });
    const categories = {
      structure: initialCategorySummary(),
      documentation: initialCategorySummary(),
      package: initialCategorySummary(),
      scripts: initialCategorySummary(),
      secrets: initialCategorySummary(),
      dependencies: initialCategorySummary(),
      git: initialCategorySummary(),
      checklist: initialCategorySummary(),
      mobile: initialCategorySummary(),
      custom: initialCategorySummary()
    };
    let totalPassed = 0;
    let totalWarnings = 0;
    let totalErrors = 0;
    let totalSkipped = 0;
    let hasExposedSecrets = false;
    for (const res of allResults) {
      const cat = categories[res.category];
      cat.total++;
      if (res.status === "pass") {
        cat.passed++;
        totalPassed++;
      } else if (res.status === "skip") {
        cat.skipped++;
        totalSkipped++;
      } else if (res.status === "warn") {
        cat.warnings++;
        totalWarnings++;
      } else if (res.status === "fail") {
        if (res.severity === "warning") {
          cat.warnings++;
          totalWarnings++;
        } else {
          cat.errors++;
          totalErrors++;
        }
        if (res.category === "secrets") {
          hasExposedSecrets = true;
        }
      }
    }
    let passed = true;
    if (this.config.failOnSecrets && hasExposedSecrets) {
      passed = false;
    } else if (this.config.failOn === "error") {
      passed = totalErrors === 0;
    } else if (this.config.failOn === "warning") {
      passed = totalErrors === 0 && totalWarnings === 0;
    } else if (this.config.failOn === "never") {
      passed = !this.config.failOnSecrets || !hasExposedSecrets;
    }
    const summary = {
      totalChecks: allResults.length,
      passed: totalPassed,
      warnings: totalWarnings,
      errors: totalErrors,
      skipped: totalSkipped,
      durationMs
    };
    return {
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      workingDirectory: this.config.workingDirectory,
      passed,
      failThreshold: this.config.failOn,
      summary,
      categories,
      results: allResults
    };
  }
};

// src/reporters/terminal-reporter.ts
import pc from "picocolors";
var STATUS_ICONS = {
  pass: pc.green("\u2713 PASS"),
  fail: pc.red("\u2717 FAIL"),
  warn: pc.yellow("\u26A0 WARN"),
  skip: pc.gray("\u25CB SKIP")
};
function formatTerminalReport(report) {
  const lines = [];
  lines.push("");
  lines.push(
    pc.bold(pc.cyan("======================================================================"))
  );
  lines.push(
    pc.bold(
      `  RELEASE READINESS EVALUATION: ${report.passed ? pc.green("PASSED") : pc.red("FAILED")}`
    )
  );
  lines.push(
    pc.bold(pc.cyan("======================================================================"))
  );
  lines.push("");
  lines.push(
    `  Total: ${pc.bold(report.summary.totalChecks)} | Passed: ${pc.green(report.summary.passed)} | Warnings: ${pc.yellow(report.summary.warnings)} | Errors: ${pc.red(report.summary.errors)} | Skipped: ${pc.gray(report.summary.skipped)} | Duration: ${report.summary.durationMs}ms`
  );
  lines.push("");
  const categoriesPresent = Array.from(
    new Set(report.results.map((r) => r.category))
  );
  for (const cat of categoriesPresent) {
    const catResults = report.results.filter((r) => r.category === cat);
    lines.push(pc.bold(pc.underline(`[${cat.toUpperCase()}]`)));
    for (const res of catResults) {
      const badge = STATUS_ICONS[res.status] || res.status;
      const filePart = res.filePath ? pc.dim(` (${res.filePath}${res.line ? `:${res.line}` : ""})`) : "";
      lines.push(`  ${badge} ${pc.bold(res.name)}${filePart}`);
      if (res.status === "fail" || res.status === "warn") {
        lines.push(`         ${pc.dim(res.message)}`);
        if (res.remediation) {
          lines.push(`         ${pc.cyan("Remediation:")} ${res.remediation}`);
        }
      }
    }
    lines.push("");
  }
  lines.push(
    pc.bold(pc.cyan("----------------------------------------------------------------------"))
  );
  if (report.passed) {
    lines.push(pc.green(pc.bold("  \u2713 All release-readiness requirements satisfied!")));
  } else {
    lines.push(
      pc.red(pc.bold(`  \u2717 Release blocked: ${report.summary.errors} error(s) must be resolved.`))
    );
  }
  lines.push(
    pc.bold(pc.cyan("----------------------------------------------------------------------"))
  );
  lines.push("");
  return lines.join("\n");
}

// src/reporters/markdown-reporter.ts
var STATUS_EMOJIS = {
  pass: "\u2705",
  fail: "\u274C",
  warn: "\u26A0\uFE0F",
  skip: "\u23ED\uFE0F"
};
var CATEGORY_NAMES = {
  structure: "Project Structure",
  documentation: "Documentation",
  package: "Package Metadata",
  scripts: "Scripts & Build",
  secrets: "Secret Scanning",
  dependencies: "Dependencies",
  git: "Git & Artifacts",
  checklist: "Release Checklist",
  mobile: "Mobile & Store Compliance",
  custom: "Custom Rules"
};
function formatMarkdownReport(report) {
  const lines = [];
  const overallStatusText = report.passed ? "PASSED" : "FAILED";
  const overallEmoji = report.passed ? "\u2705" : "\u274C";
  lines.push(`# ${overallEmoji} Release Readiness Evaluation: ${overallStatusText}`);
  lines.push("");
  lines.push(
    `> **Evaluated at:** \`${report.timestamp}\` | **Duration:** \`${report.summary.durationMs}ms\` | **Threshold:** \`${report.failThreshold}\``
  );
  lines.push("");
  lines.push("### \u{1F4CA} Summary Overview");
  lines.push("");
  lines.push("| Metric | Count |");
  lines.push("| :--- | :---: |");
  lines.push(`| **Total Checks** | ${report.summary.totalChecks} |`);
  lines.push(`| **Passed** \u2705 | ${report.summary.passed} |`);
  lines.push(`| **Warnings** \u26A0\uFE0F | ${report.summary.warnings} |`);
  lines.push(`| **Errors** \u274C | ${report.summary.errors} |`);
  lines.push(`| **Skipped** \u23ED\uFE0F | ${report.summary.skipped} |`);
  lines.push("");
  lines.push("### \u{1F4C2} Category Breakdown");
  lines.push("");
  lines.push("| Category | Total | Passed | Warnings | Errors | Status |");
  lines.push("| :--- | :---: | :---: | :---: | :---: | :---: |");
  for (const [catKey, summary] of Object.entries(report.categories)) {
    if (summary.total === 0) continue;
    let catStatus = "\u2705 Pass";
    if (summary.errors > 0) catStatus = "\u274C Fail";
    else if (summary.warnings > 0) catStatus = "\u26A0\uFE0F Warn";
    else if (summary.skipped === summary.total) catStatus = "\u23ED\uFE0F Skip";
    const catName = CATEGORY_NAMES[catKey] || catKey;
    lines.push(
      `| ${catName} | ${summary.total} | ${summary.passed} | ${summary.warnings} | ${summary.errors} | ${catStatus} |`
    );
  }
  lines.push("");
  const actionableFindings = report.results.filter(
    (r) => r.status === "fail" || r.status === "warn"
  );
  if (actionableFindings.length > 0) {
    lines.push("### \u26A0\uFE0F Actionable Findings");
    lines.push("");
    for (const finding of actionableFindings) {
      const emoji = finding.status === "fail" ? "\u274C" : "\u26A0\uFE0F";
      const fileLoc = finding.filePath ? `\`${finding.filePath}${finding.line ? `:${finding.line}` : ""}\`` : "Project Root";
      lines.push(`#### ${emoji} [${finding.id}] ${finding.name}`);
      lines.push("");
      lines.push(`- **Location:** ${fileLoc}`);
      lines.push(`- **Severity:** \`${finding.severity}\``);
      lines.push(`- **Issue:** ${finding.message}`);
      if (finding.remediation) {
        lines.push(`- **Remediation:** \u{1F4A1} ${finding.remediation}`);
      }
      lines.push("");
    }
  } else {
    lines.push("### \u{1F389} No Blocking Issues Identified");
    lines.push("");
    lines.push("All evaluated criteria satisfied release-readiness requirements.");
    lines.push("");
  }
  lines.push("<details>");
  lines.push(
    "<summary><b>\u{1F50D} View All Evaluated Checks (" + report.results.length + ")</b></summary>"
  );
  lines.push("");
  lines.push("| Check ID | Category | Name | Status | Message |");
  lines.push("| :--- | :--- | :--- | :---: | :--- |");
  for (const res of report.results) {
    const statusEmoji = STATUS_EMOJIS[res.status] || res.status;
    const catName = CATEGORY_NAMES[res.category] || res.category;
    const safeMsg = res.message.replace(/\|/g, "\\|").replace(/\n/g, " ");
    lines.push(`| \`${res.id}\` | ${catName} | ${res.name} | ${statusEmoji} | ${safeMsg} |`);
  }
  lines.push("");
  lines.push("</details>");
  lines.push("");
  return lines.join("\n");
}

// src/reporters/json-reporter.ts
function formatJsonReport(report, space = 2) {
  return JSON.stringify(report, null, space);
}

// src/reporters/sarif-reporter.ts
function mapSarifLevel(result) {
  if (result.severity === "error") return "error";
  if (result.severity === "warning") return "warning";
  return "note";
}
function formatSarifReport(report, space = 2) {
  const actionable = report.results.filter((r) => r.status === "fail" || r.status === "warn");
  const rulesMap = /* @__PURE__ */ new Map();
  for (const r of actionable) {
    if (!rulesMap.has(r.id)) {
      rulesMap.set(r.id, {
        id: r.id,
        name: r.name,
        shortDescription: { text: r.name },
        fullDescription: { text: r.remediation || r.message },
        defaultConfiguration: { level: mapSarifLevel(r) },
        properties: { category: r.category }
      });
    }
  }
  const sarifResults = actionable.map((r) => ({
    ruleId: r.id,
    level: mapSarifLevel(r),
    message: {
      text: r.remediation ? `${r.message} Remediation: ${r.remediation}` : r.message
    },
    locations: [
      {
        physicalLocation: {
          artifactLocation: {
            uri: (r.filePath || "package.json").replaceAll("\\", "/")
          },
          ...r.line ? {
            region: {
              startLine: r.line,
              ...r.column ? { startColumn: r.column } : {}
            }
          } : {}
        }
      }
    ]
  }));
  const sarif = {
    $schema: "https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/Schemata/sarif-schema-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "release-readiness-action",
            version: PACKAGE_VERSION,
            informationUri: "https://github.com/adamblansett/release-readiness-action",
            rules: Array.from(rulesMap.values())
          }
        },
        results: sarifResults
      }
    ]
  };
  return JSON.stringify(sarif, null, space);
}

// src/mcp.ts
import { resolve as resolve5 } from "node:path";
var MCP_PROTOCOL_VERSION = "2024-11-05";
var SERVER_INFO = {
  name: "release-readiness-action",
  version: PACKAGE_VERSION
};
var MCP_TOOLS = [
  {
    name: "check_release_readiness",
    description: "Evaluate a repository for release-readiness across structure, documentation, package metadata, scripts, secrets, dependencies, and optional mobile store compliance.",
    inputSchema: {
      type: "object",
      properties: {
        cwd: { type: "string", description: 'Repository directory path (defaults to ".").' },
        configPath: {
          type: "string",
          description: "Optional path to .release-readiness.yml/.json."
        },
        failOn: { type: "string", enum: ["error", "warning", "never"] },
        checkSecrets: { type: "boolean" },
        mobile: { type: "boolean", description: "Enable opt-in iOS/Android/Flutter/Expo checks." }
      }
    }
  },
  {
    name: "scan_repo_secrets",
    description: "Run the zero-leak local secret scanner across a repository directory and return redacted findings.",
    inputSchema: {
      type: "object",
      properties: {
        cwd: {
          type: "string",
          description: 'Repository directory path to scan (defaults to ".").'
        },
        maxFileSizeKb: { type: "number", description: "Skip files larger than this KB cap." }
      }
    }
  },
  {
    name: "generate_sarif_report",
    description: "Evaluate a repository and render findings as SARIF v2.1.0 JSON for GitHub Code Scanning.",
    inputSchema: {
      type: "object",
      properties: {
        cwd: { type: "string", description: 'Repository directory path (defaults to ".").' },
        configPath: { type: "string" }
      }
    }
  }
];
async function runEngine(args) {
  const cwd = typeof args.cwd === "string" && args.cwd.trim() ? resolve5(args.cwd.trim()) : resolve5(".");
  const overrides = {};
  if (typeof args.failOn === "string") {
    overrides.failOn = args.failOn;
  }
  if (typeof args.checkSecrets === "boolean") {
    overrides.secrets = { enabled: args.checkSecrets };
  }
  if (typeof args.mobile === "boolean") {
    overrides.mobile = { enabled: args.mobile };
  }
  const { config } = loadConfig({
    cwd,
    configPath: typeof args.configPath === "string" ? args.configPath : void 0,
    overrides
  });
  const engine = new ReleaseReadinessEngine(config);
  return await engine.evaluate();
}
async function executeTool(toolName, args) {
  if (toolName === "check_release_readiness") {
    const report = await runEngine(args);
    return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }] };
  }
  if (toolName === "scan_repo_secrets") {
    const cwd = typeof args.cwd === "string" && args.cwd.trim() ? resolve5(args.cwd.trim()) : resolve5(".");
    const { config } = loadConfig({ cwd });
    const collector = new FileCollector({
      workingDirectory: cwd,
      excludePatterns: config.secrets.excludePaths,
      maxFileSizeKb: typeof args.maxFileSizeKb === "number" ? args.maxFileSizeKb : config.secrets.maxFileSizeKb
    });
    const context = collector.createContext();
    const scanner = new SecretScanner({ ...config.secrets, enabled: true });
    const results = scanner.scan(context);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ directory: cwd, checks: results }, null, 2)
        }
      ]
    };
  }
  if (toolName === "generate_sarif_report") {
    const report = await runEngine(args);
    return { content: [{ type: "text", text: formatSarifReport(report) }] };
  }
  throw new Error(`Unknown tool: ${toolName}`);
}
async function handleMcpRequest(req) {
  const { id, method, params } = req;
  if (method === "notifications/initialized" || method === "$/cancelRequest") {
    return null;
  }
  const rpcId = id ?? null;
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id: rpcId,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO
      }
    };
  }
  if (method === "ping") {
    return { jsonrpc: "2.0", id: rpcId, result: {} };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id: rpcId, result: { tools: MCP_TOOLS } };
  }
  if (method === "tools/call") {
    const toolName = String(params?.name ?? "");
    const args = params?.arguments ?? {};
    try {
      const result = await executeTool(toolName, args);
      return { jsonrpc: "2.0", id: rpcId, result };
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("Unknown tool:")) {
        return { jsonrpc: "2.0", id: rpcId, error: { code: -32601, message: err.message } };
      }
      return {
        jsonrpc: "2.0",
        id: rpcId,
        result: {
          isError: true,
          content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }]
        }
      };
    }
  }
  if (id === void 0) return null;
  return {
    jsonrpc: "2.0",
    id: rpcId,
    error: { code: -32601, message: `Method not found: ${method}` }
  };
}
function startMcpServer() {
  let buffer = Buffer.alloc(0);
  const dispatchMessage = (rawJson) => {
    try {
      const req = JSON.parse(rawJson);
      void handleMcpRequest(req).then((res) => {
        if (res) process.stdout.write(`${JSON.stringify(res)}
`);
      });
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}
`
      );
    }
  };
  process.stdin.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const asText = buffer.toString("utf-8");
      if (asText.startsWith("Content-Length:")) {
        const headerEnd = buffer.indexOf("\r\n\r\n");
        const altEnd = headerEnd === -1 ? buffer.indexOf("\n\n") : headerEnd;
        const sepLen = headerEnd !== -1 ? 4 : 2;
        if (altEnd === -1) break;
        const header = buffer.subarray(0, altEnd).toString("utf-8");
        const match = /Content-Length:\s*(\d+)/i.exec(header);
        if (!match?.[1]) {
          buffer = buffer.subarray(altEnd + sepLen);
          continue;
        }
        const length = parseInt(match[1], 10);
        const total = altEnd + sepLen + length;
        if (buffer.length < total) break;
        const body = buffer.subarray(altEnd + sepLen, total).toString("utf-8");
        buffer = buffer.subarray(total);
        dispatchMessage(body);
      } else {
        const nlIdx = buffer.indexOf("\n");
        if (nlIdx === -1) break;
        const line = buffer.subarray(0, nlIdx).toString("utf-8").trim();
        buffer = buffer.subarray(nlIdx + 1);
        if (line) dispatchMessage(line);
      }
    }
  });
}

// src/cli/index.ts
var STARTER_CONFIG_YAML = `# Release Readiness Action Configuration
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
async function runCli() {
  if (process.argv.includes("--mcp") || process.argv[2] === "mcp") {
    startMcpServer();
    return;
  }
  const program = new Command();
  program.name("release-readiness").description("Evaluate software release-readiness before release or deployment").version(PACKAGE_VERSION).option("-c, --config <path>", "Path to configuration file (.release-readiness.yml or .json)").option("-d, --cwd <path>", "Working directory to evaluate", ".").option("--fail-on <level>", "Fail threshold: error, warning, or never (default: error)").option("--execute-scripts", "Execute configured scripts (safe opt-in)", false).option("--check-uncommitted", "Fail if git working tree has uncommitted changes", false).option("--no-secrets", "Disable secret scanning").option("--mobile", "Enable opt-in mobile and app store compliance checks", false).option(
    "--mobile-platforms <platforms>",
    "Comma-separated mobile platforms: ios, android, flutter, expo"
  ).option("--json", "Output report as JSON").option("--markdown", "Output report as Markdown").option("--sarif <path>", "Write SARIF v2.1.0 report to file").option("--mcp", "Start a Model Context Protocol (MCP) JSON-RPC 2.0 stdio server").option("--init", "Generate a starter .release-readiness.yml config file");
  program.parse(process.argv);
  const opts = program.opts();
  if (opts.init) {
    const targetPath = resolve6(opts.cwd, ".release-readiness.yml");
    if (existsSync5(targetPath)) {
      console.error(pc2.yellow(`Configuration file already exists at: ${targetPath}`));
      process.exit(1);
    }
    writeFileSync(targetPath, STARTER_CONFIG_YAML, "utf-8");
    console.log(pc2.green(`\u2713 Created starter configuration at: ${targetPath}`));
    process.exit(0);
  }
  try {
    const overrides = {};
    if (opts.failOn !== void 0) {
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
    if (opts.mobile || opts.mobilePlatforms !== void 0) {
      const mobileOverrides = {};
      if (opts.mobile) {
        mobileOverrides.enabled = true;
      }
      if (typeof opts.mobilePlatforms === "string") {
        const parsed = opts.mobilePlatforms.split(",").map((s) => s.trim().toLowerCase()).filter((s) => s.length > 0);
        if (parsed.length > 0) {
          mobileOverrides.platforms = parsed;
        }
      }
      overrides.mobile = mobileOverrides;
    }
    const { config, configFilePath } = loadConfig({
      cwd: opts.cwd,
      configPath: opts.config,
      overrides
    });
    if (configFilePath && !opts.json && !opts.markdown) {
      console.log(pc2.dim(`Using configuration from: ${configFilePath}`));
    }
    const engine = new ReleaseReadinessEngine(config);
    const report = await engine.evaluate();
    if (opts.sarif) {
      writeFileSync(resolve6(opts.cwd, opts.sarif), formatSarifReport(report), "utf-8");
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
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(pc2.red(`Error: ${msg}`));
    process.exit(2);
  }
}
function isExecutedDirectly() {
  const argvPath = process.argv[1];
  if (!argvPath) return false;
  try {
    return realpathSync2(fileURLToPath(import.meta.url)) === realpathSync2(resolve6(argvPath));
  } catch {
    return resolve6(fileURLToPath(import.meta.url)) === resolve6(argvPath);
  }
}
if (isExecutedDirectly()) {
  runCli();
}
export {
  runCli
};
