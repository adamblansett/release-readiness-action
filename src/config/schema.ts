import { z } from 'zod';

export const CustomRuleSchema = z.object({
  id: z.string().min(1, 'Rule ID is required').max(100),
  name: z.string().min(1, 'Rule name is required').max(200),
  file: z.string().min(1, 'Target file is required').max(1024),
  mustExist: z.boolean().optional(),
  pattern: z.string().max(4096).optional(),
  forbiddenPattern: z.string().max(4096).optional(),
  message: z.string().max(2048).optional(),
  severity: z.enum(['error', 'warning', 'info']).default('error'),
});

export const ScriptCommandSchema = z.object({
  name: z.string().min(1, 'Command name is required').max(100),
  command: z.string().min(1, 'Command executable is required').max(512),
  args: z.array(z.string().max(4096)).max(200).default([]),
  timeoutMs: z.number().int().positive().max(3600000).default(60000),
  required: z.boolean().default(true),
});

export const RequiredDocSchema = z.object({
  path: z.string().min(1, 'Document path is required').max(1024),
  minSize: z.number().int().nonnegative().optional(),
  title: z.string().max(200).optional(),
});

export const SecretPatternSchema = z.object({
  name: z.string().min(1, 'Secret pattern name is required').max(100),
  pattern: z.string().min(1, 'Regex pattern is required').max(4096),
});

export const ReleaseReadinessConfigSchema = z
  .object({
    workingDirectory: z.string().default('.'),
    failOn: z.enum(['error', 'warning', 'never']).default('error'),
    failOnSecrets: z.boolean().default(true),

    structure: z
      .object({
        checkReadme: z.boolean().default(true),
        checkLicense: z.boolean().default(true),
        checkChangelog: z.boolean().default(false),
        checkSecurityPolicy: z.boolean().default(false),
        checkContributing: z.boolean().default(false),
        checkCodeowners: z.boolean().default(false),
        checkCiWorkflow: z.boolean().default(true),
        checkReleaseNotes: z.boolean().default(false),
        requiredFiles: z.array(z.string().max(1024)).max(500).default([]),
        requiredDirectories: z.array(z.string().max(1024)).max(500).default([]),
      })
      .prefault({}),

    documentation: z
      .object({
        minFileSizeBytes: z.number().int().nonnegative().default(20),
        disallowPlaceholders: z.boolean().default(true),
        placeholderPatterns: z
          .array(z.string().max(1024))
          .max(200)
          .default([
            'TODO',
            'FIXME',
            'LOREM IPSUM',
            '[PROJECT NAME]',
            '<INSERT',
            'CHANGEME',
            'REPLACE_ME',
            'COMING SOON',
          ]),
        requiredDocs: z.array(RequiredDocSchema).max(500).default([]),
      })
      .prefault({}),

    packageMetadata: z
      .object({
        enabled: z.boolean().default(true),
        requireName: z.boolean().default(true),
        requireVersion: z.boolean().default(true),
        requireDescription: z.boolean().default(false),
        requireLicense: z.boolean().default(true),
        requireRepository: z.boolean().default(false),
        validateSemver: z.boolean().default(true),
        validateEntryPoints: z.boolean().default(true),
        validateFilesWhitelist: z.boolean().default(true),
        checkTagVersionMatch: z.boolean().default(false),
      })
      .prefault({}),

    scripts: z
      .object({
        execute: z.boolean().default(false),
        requiredScripts: z.array(z.string().max(1024)).max(200).default([]),
        commands: z.array(ScriptCommandSchema).max(100).default([]),
        timeoutMs: z.number().int().positive().default(60000),
        maxOutputBytes: z.number().int().positive().default(1048576), // 1MB
      })
      .prefault({}),

    secrets: z
      .object({
        enabled: z.boolean().default(true),
        maxFileSizeKb: z.number().int().positive().default(512),
        excludePaths: z
          .array(z.string().max(1024))
          .max(500)
          .default([
            'node_modules/**',
            'dist/**',
            'build/**',
            '.git/**',
            'coverage/**',
            '*.lock',
            'package-lock.json',
            '*.png',
            '*.jpg',
            '*.jpeg',
            '*.gif',
            '*.svg',
            '*.ico',
            '*.pdf',
            '*.woff',
            '*.woff2',
            '*.ttf',
            '*.eot',
            '*.mp3',
            '*.mp4',
          ]),
        includeUntracked: z.boolean().default(true),
        additionalPatterns: z.array(SecretPatternSchema).max(200).default([]),
      })
      .prefault({}),

    dependencies: z
      .object({
        checkLockfile: z.boolean().default(true),
        checkMultipleLockfiles: z.boolean().default(true),
        audit: z.boolean().default(false),
        auditLevel: z.enum(['critical', 'high', 'moderate', 'low']).default('high'),
      })
      .prefault({}),

    git: z
      .object({
        checkUncommitted: z.boolean().default(false),
        checkBranch: z.boolean().default(false),
        allowedBranches: z
          .array(z.string().max(1024))
          .max(100)
          .default(['main', 'master', 'release/*']),
      })
      .prefault({}),

    checklist: z
      .object({
        checklistFile: z.string().optional(),
        requireAllCompleted: z.boolean().default(true),
        requiredItems: z.array(z.string().max(1024)).max(500).default([]),
      })
      .prefault({}),

    reporting: z
      .object({
        format: z.enum(['all', 'summary', 'markdown', 'json', 'console']).default('all'),
        summaryFile: z.string().optional(),
        jsonOutputFile: z.string().optional(),
        sarifFile: z.string().optional(),
        annotateGitHub: z.boolean().default(true),
        createSummary: z.boolean().default(true),
      })
      .prefault({}),

    mobile: z
      .object({
        enabled: z.boolean().default(false),
        platforms: z
          .array(z.enum(['ios', 'android', 'flutter', 'expo']))
          .max(10)
          .default(['ios', 'android', 'flutter', 'expo']),
        ios: z
          .object({
            enabled: z.boolean().default(true),
            infoPlistPath: z.string().max(1024).optional(),
            requirePrivacyManifest: z.boolean().default(true),
            requireUsageDescriptions: z.boolean().default(true),
            requireNonExemptEncryptionFlag: z.boolean().default(false),
            disallowArbitraryLoads: z.boolean().default(true),
            allowedEntitlements: z.array(z.string().max(256)).max(100).optional(),
          })
          .prefault({}),
        android: z
          .object({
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
            forbiddenPermissions: z
              .array(z.string().max(256))
              .max(100)
              .default([
                'android.permission.QUERY_ALL_PACKAGES',
                'android.permission.REQUEST_INSTALL_PACKAGES',
                'android.permission.MANAGE_EXTERNAL_STORAGE',
              ]),
          })
          .prefault({}),
        crossPlatform: z
          .object({
            checkFlutterPubspec: z.boolean().default(true),
            checkExpoConfig: z.boolean().default(true),
            checkVersionAlignment: z.boolean().default(true),
            disallowTestKeysAndLocalEndpoints: z.boolean().default(true),
            excludePaths: z
              .array(z.string().max(1024))
              .max(500)
              .default([
                'test/**',
                'tests/**',
                '__tests__/**',
                'integration_test/**',
                '*.test.*',
                '*.spec.*',
                '*.example',
                '*.sample',
                '*.template',
                'docs/**',
                'README.md',
                'CHANGELOG.md',
              ]),
          })
          .prefault({}),
        storeCompliance: z
          .object({
            requiredUrls: z.array(z.string().max(1024)).max(50).default([]),
            requirePrivacyPolicyUrl: z.boolean().default(false),
            requireTermsUrl: z.boolean().default(false),
            requireSupportUrl: z.boolean().default(false),
            requireAccountDeletionReference: z.boolean().default(false),
            checkSubscriptions: z.boolean().default(true),
            requireRestorePurchases: z.boolean().default(true),
            requireSubscriptionDisclosures: z.boolean().default(true),
          })
          .prefault({}),
      })
      .prefault({}),

    customRules: z.array(CustomRuleSchema).max(500).default([]),
  })
  .strict(); // Strict mode ensures unknown configuration options fail safely and are not ignored

export type ReleaseReadinessConfig = z.infer<typeof ReleaseReadinessConfigSchema>;
export type RawReleaseReadinessConfig = z.input<typeof ReleaseReadinessConfigSchema>;
