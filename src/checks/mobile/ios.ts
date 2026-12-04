import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
import { getLocationFromIndex } from '../../utils/text.js';

export interface IosMetadata {
  detected: boolean;
  version?: string;
  buildNumber?: string;
  bundleId?: string;
}

const IOS_EXCLUDED_PATH_REGEX =
  /(?:^|\/)(?:Pods|build|DerivedData|\.build|Tests|UnitTests|UITests)\//i;
const PLACEHOLDER_REGEX = /\b(?:TODO|FIXME|TBD|CHANGEME|REPLACE_ME|PLACEHOLDER)\b/i;

function isExcludedIosPath(relPath: string): boolean {
  return IOS_EXCLUDED_PATH_REGEX.test(relPath);
}

function findInfoPlistPath(context: EngineContext, configuredPath?: string): string | undefined {
  if (configuredPath) {
    return context.hasFile(configuredPath) ? configuredPath : undefined;
  }

  const candidates = context.files
    .map((f) => f.relativePath)
    .filter((p) => !isExcludedIosPath(p) && (p === 'Info.plist' || p.endsWith('/Info.plist')));

  if (candidates.length === 0) return undefined;

  const flutterPreferred = candidates.find((p) => p === 'ios/Runner/Info.plist');
  if (flutterPreferred) return flutterPreferred;

  const iosDirPreferred = candidates.find((p) => p.startsWith('ios/'));
  return iosDirPreferred ?? candidates[0];
}

function getPlistStringValue(content: string, key: string): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<key>\\s*${escaped}\\s*</key>\\s*<string>([\\s\\S]*?)</string>`);
  const match = regex.exec(content);
  return match?.[1]?.trim();
}

function hasIosMarkers(context: EngineContext, configuredPath?: string): boolean {
  if (configuredPath) return true;
  return context.files.some((f) => {
    const p = f.relativePath;
    if (isExcludedIosPath(p)) return false;
    return (
      p === 'Info.plist' ||
      p.endsWith('/Info.plist') ||
      p.endsWith('/PrivacyInfo.xcprivacy') ||
      p === 'PrivacyInfo.xcprivacy' ||
      p.endsWith('.entitlements') ||
      p.includes('.xcodeproj/') ||
      p === 'Podfile' ||
      p.endsWith('/Podfile')
    );
  });
}

function isAttSdkReferenced(context: EngineContext): boolean {
  const attRegex = /\b(?:ATTrackingManager|app_tracking_transparency|expo-tracking-transparency)\b/;
  for (const file of context.files) {
    const p = file.relativePath;
    if (
      isExcludedIosPath(p) ||
      p.startsWith('node_modules/') ||
      p.startsWith('tests/') ||
      p.startsWith('test/')
    ) {
      continue;
    }
    const isRelevant =
      p === 'pubspec.yaml' ||
      p === 'package.json' ||
      p.endsWith('/package.json') ||
      p.endsWith('Podfile') ||
      file.extension === '.swift' ||
      file.extension === '.m' ||
      file.extension === '.mm' ||
      file.extension === '.dart' ||
      file.extension === '.ts' ||
      file.extension === '.tsx' ||
      file.extension === '.js' ||
      file.extension === '.jsx';
    if (!isRelevant) continue;
    const content = context.readFile(p);
    if (content && attRegex.test(content)) {
      return true;
    }
  }
  return false;
}

export function runIosChecks(
  context: EngineContext,
  config: ReleaseReadinessConfig['mobile']['ios'],
): { results: CheckResult[]; meta: IosMetadata } {
  if (!config.enabled || !hasIosMarkers(context, config.infoPlistPath)) {
    return { results: [], meta: { detected: false } };
  }

  const results: CheckResult[] = [];
  const meta: IosMetadata = { detected: true };

  const infoPlistPath = findInfoPlistPath(context, config.infoPlistPath);

  if (!infoPlistPath) {
    results.push({
      id: 'MOB-IOS-INFO-PLIST',
      category: 'mobile',
      name: 'iOS Info.plist Presence',
      status: 'fail',
      severity: 'error',
      filePath: config.infoPlistPath || 'ios/Runner/Info.plist',
      message: config.infoPlistPath
        ? `Configured iOS Info.plist was not found at "${config.infoPlistPath}".`
        : 'iOS project files detected, but Info.plist was not found.',
      remediation: 'Add or restore Info.plist for your iOS app target.',
    });
  } else {
    const plistContent = context.readFile(infoPlistPath);
    if (!plistContent || plistContent.trim().length === 0) {
      results.push({
        id: 'MOB-IOS-INFO-PLIST',
        category: 'mobile',
        name: 'iOS Info.plist Content',
        status: 'fail',
        severity: 'error',
        filePath: infoPlistPath,
        message: `iOS Info.plist at "${infoPlistPath}" is empty or unreadable.`,
        remediation: 'Ensure Info.plist contains valid XML property list metadata.',
      });
    } else {
      const shortVersion = getPlistStringValue(plistContent, 'CFBundleShortVersionString');
      const bundleVersion = getPlistStringValue(plistContent, 'CFBundleVersion');
      const bundleId = getPlistStringValue(plistContent, 'CFBundleIdentifier');

      if (shortVersion && !shortVersion.includes('$(')) {
        meta.version = shortVersion;
      }
      if (bundleVersion && !bundleVersion.includes('$(')) {
        meta.buildNumber = bundleVersion;
      }
      if (bundleId && !bundleId.includes('$(')) {
        meta.bundleId = bundleId;
      }

      // 1. Version & Build keys
      if (!shortVersion || !bundleVersion) {
        const missingKeys = [
          !shortVersion ? 'CFBundleShortVersionString' : null,
          !bundleVersion ? 'CFBundleVersion' : null,
        ].filter(Boolean);
        results.push({
          id: 'MOB-IOS-VERSION',
          category: 'mobile',
          name: 'iOS Version & Build Keys',
          status: 'fail',
          severity: 'error',
          filePath: infoPlistPath,
          message: `Missing required version keys in "${infoPlistPath}": ${missingKeys.join(', ')}.`,
          remediation:
            'Define CFBundleShortVersionString and CFBundleVersion in Info.plist before App Store submission.',
        });
      } else {
        results.push({
          id: 'MOB-IOS-VERSION',
          category: 'mobile',
          name: 'iOS Version & Build Keys',
          status: 'pass',
          severity: 'info',
          filePath: infoPlistPath,
          message: `iOS version metadata present (${shortVersion} / build ${bundleVersion}).`,
        });
      }

      // 2. Usage descriptions
      if (config.requireUsageDescriptions) {
        const usageRegex =
          /<key>\s*(NS[A-Za-z0-9]+UsageDescription)\s*<\/key>\s*<string>([\s\S]*?)<\/string>/g;
        let match: RegExpExecArray | null;
        let checkedCount = 0;
        let hasUsageIssue = false;

        while ((match = usageRegex.exec(plistContent)) !== null) {
          checkedCount++;
          const keyName = match[1] ?? 'NSUsageDescription';
          const descText = (match[2] ?? '').trim();
          const loc = getLocationFromIndex(plistContent, match.index);

          if (descText.length < 8 || PLACEHOLDER_REGEX.test(descText)) {
            hasUsageIssue = true;
            results.push({
              id: `MOB-IOS-USAGE-DESC-${keyName}`,
              category: 'mobile',
              name: `iOS Usage Description: ${keyName}`,
              status: 'fail',
              severity: 'error',
              filePath: infoPlistPath,
              line: loc.line,
              column: loc.column,
              message: `Usage description for "${keyName}" in "${infoPlistPath}" is empty, trivial, or contains a placeholder.`,
              remediation: `Provide a clear, user-facing explanation in "${keyName}" describing why your app needs this permission (App Store Guideline 5.1.1).`,
            });
          }
        }

        if (checkedCount > 0 && !hasUsageIssue) {
          results.push({
            id: 'MOB-IOS-USAGE-DESC',
            category: 'mobile',
            name: 'iOS Purpose Strings',
            status: 'pass',
            severity: 'info',
            filePath: infoPlistPath,
            message: `Validated ${checkedCount} iOS NS*UsageDescription string(s) in "${infoPlistPath}".`,
          });
        }

        // ATT framework check
        if (isAttSdkReferenced(context)) {
          const attDesc = getPlistStringValue(plistContent, 'NSUserTrackingUsageDescription');
          if (!attDesc || attDesc.length < 8 || PLACEHOLDER_REGEX.test(attDesc)) {
            results.push({
              id: 'MOB-IOS-ATT-DESC',
              category: 'mobile',
              name: 'iOS App Tracking Transparency String',
              status: 'fail',
              severity: 'error',
              filePath: infoPlistPath,
              message:
                'App Tracking Transparency SDK usage detected, but NSUserTrackingUsageDescription is missing or invalid in Info.plist.',
              remediation:
                'Add a valid NSUserTrackingUsageDescription key to Info.plist explaining why tracking permission is requested.',
            });
          }
        }
      }

      // 3. App Transport Security (ATS)
      if (config.disallowArbitraryLoads) {
        const atsRegex = /<key>\s*NSAllowsArbitraryLoads\s*<\/key>\s*<true\s*\/>/i;
        const atsMatch = atsRegex.exec(plistContent);
        if (atsMatch) {
          const loc = getLocationFromIndex(plistContent, atsMatch.index);
          results.push({
            id: 'MOB-IOS-ATS',
            category: 'mobile',
            name: 'iOS App Transport Security',
            status: 'fail',
            severity: 'error',
            filePath: infoPlistPath,
            line: loc.line,
            column: loc.column,
            message: `NSAllowsArbitraryLoads is enabled (<true/>) in "${infoPlistPath}" on line ${loc.line}.`,
            remediation:
              'Remove NSAllowsArbitraryLoads or restrict exceptions to specific domains via NSExceptionDomains.',
          });
        } else {
          results.push({
            id: 'MOB-IOS-ATS',
            category: 'mobile',
            name: 'iOS App Transport Security',
            status: 'pass',
            severity: 'info',
            filePath: infoPlistPath,
            message: 'NSAllowsArbitraryLoads is not enabled in Info.plist.',
          });
        }
      }

      // 4. Export Compliance flag
      if (config.requireNonExemptEncryptionFlag) {
        const hasEncryptionKey = /<key>\s*ITSAppUsesNonExemptEncryption\s*<\/key>/.test(
          plistContent,
        );
        if (!hasEncryptionKey) {
          results.push({
            id: 'MOB-IOS-ENCRYPTION',
            category: 'mobile',
            name: 'iOS Export Compliance Key',
            status: 'fail',
            severity: 'warning',
            filePath: infoPlistPath,
            message: `ITSAppUsesNonExemptEncryption key is not set in "${infoPlistPath}".`,
            remediation:
              'Declare ITSAppUsesNonExemptEncryption (<false/> or <true/>) in Info.plist to streamline App Store Connect export compliance.',
          });
        } else {
          results.push({
            id: 'MOB-IOS-ENCRYPTION',
            category: 'mobile',
            name: 'iOS Export Compliance Key',
            status: 'pass',
            severity: 'info',
            filePath: infoPlistPath,
            message: 'ITSAppUsesNonExemptEncryption is declared in Info.plist.',
          });
        }
      }
    }
  }

  // 5. Privacy Manifest (PrivacyInfo.xcprivacy)
  if (config.requirePrivacyManifest) {
    const privacyCandidates = context.files
      .map((f) => f.relativePath)
      .filter(
        (p) =>
          !isExcludedIosPath(p) &&
          (p === 'PrivacyInfo.xcprivacy' || p.endsWith('/PrivacyInfo.xcprivacy')),
      );
    const privacyPath = privacyCandidates.find((p) => p.startsWith('ios/')) ?? privacyCandidates[0];

    if (!privacyPath) {
      results.push({
        id: 'MOB-IOS-PRIVACY-MANIFEST',
        category: 'mobile',
        name: 'iOS Privacy Manifest Presence',
        status: 'fail',
        severity: 'error',
        filePath: 'ios/Runner/PrivacyInfo.xcprivacy',
        message: 'No PrivacyInfo.xcprivacy manifest found in the iOS project.',
        remediation:
          'Add a valid PrivacyInfo.xcprivacy manifest declaring required-reason APIs and collected data types.',
      });
    } else {
      const privacyContent = context.readFile(privacyPath);
      if (
        !privacyContent ||
        (!privacyContent.includes('<plist') && !privacyContent.includes('NSPrivacy'))
      ) {
        results.push({
          id: 'MOB-IOS-PRIVACY-MANIFEST',
          category: 'mobile',
          name: 'iOS Privacy Manifest Content',
          status: 'fail',
          severity: 'error',
          filePath: privacyPath,
          message: `Privacy manifest "${privacyPath}" is empty or does not contain valid plist/privacy declarations.`,
          remediation: 'Populate PrivacyInfo.xcprivacy with valid Apple privacy manifest XML.',
        });
      } else {
        results.push({
          id: 'MOB-IOS-PRIVACY-MANIFEST',
          category: 'mobile',
          name: 'iOS Privacy Manifest Presence',
          status: 'pass',
          severity: 'info',
          filePath: privacyPath,
          message: `iOS Privacy Manifest found at "${privacyPath}".`,
        });
      }
    }
  }

  // 6. Entitlements
  const entitlementFiles = context.files
    .map((f) => f.relativePath)
    .filter((p) => !isExcludedIosPath(p) && p.endsWith('.entitlements'));

  if (entitlementFiles.length > 0) {
    let hasEntitlementFailure = false;
    const allowedSet = config.allowedEntitlements ? new Set(config.allowedEntitlements) : null;

    for (const entFile of entitlementFiles) {
      const entContent = context.readFile(entFile);
      if (!entContent) continue;

      const apsDevMatch =
        /<key>\s*aps-environment\s*<\/key>\s*<string>\s*development\s*<\/string>/i.exec(entContent);
      if (apsDevMatch) {
        const loc = getLocationFromIndex(entContent, apsDevMatch.index);
        results.push({
          id: 'MOB-IOS-APS-DEV',
          category: 'mobile',
          name: 'iOS Push Notification Environment',
          status: 'warn',
          severity: 'warning',
          filePath: entFile,
          line: loc.line,
          column: loc.column,
          message: `Entitlements file "${entFile}" sets aps-environment to "development" on line ${loc.line}.`,
          remediation:
            'Ensure release App Store builds sign with production aps-environment (or verify Xcode overrides it during archive).',
        });
      }

      if (allowedSet) {
        const keyRegex = /<key>\s*([^<\s][^<]*?)\s*<\/key>/g;
        let keyMatch: RegExpExecArray | null;
        while ((keyMatch = keyRegex.exec(entContent)) !== null) {
          const entKey = keyMatch[1]?.trim();
          if (!entKey) continue;
          if (!allowedSet.has(entKey)) {
            hasEntitlementFailure = true;
            const loc = getLocationFromIndex(entContent, keyMatch.index);
            results.push({
              id: `MOB-IOS-UNAPPROVED-ENTITLEMENT-${entKey.replace(/[^a-zA-Z0-9]/g, '_')}`,
              category: 'mobile',
              name: `Unapproved iOS Entitlement: ${entKey}`,
              status: 'fail',
              severity: 'error',
              filePath: entFile,
              line: loc.line,
              column: loc.column,
              message: `Entitlement "${entKey}" in "${entFile}" is not listed in mobile.ios.allowedEntitlements.`,
              remediation: `Remove "${entKey}" from "${entFile}" or add it to mobile.ios.allowedEntitlements after review.`,
            });
          }
        }
      }
    }

    if (!hasEntitlementFailure) {
      results.push({
        id: 'MOB-IOS-ENTITLEMENTS',
        category: 'mobile',
        name: 'iOS Entitlements Hygiene',
        status: 'pass',
        severity: 'info',
        filePath: entitlementFiles[0],
        message: `Validated ${entitlementFiles.length} iOS entitlements file(s).`,
      });
    }
  }

  return { results, meta };
}
