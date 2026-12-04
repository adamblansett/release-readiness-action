import { parse as parseYaml } from 'yaml';
import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
import type { IosMetadata } from './ios.js';
import type { AndroidMetadata } from './android.js';
import { matchesPattern } from '../../utils/path-utils.js';
import { redactSecret } from '../../utils/redaction.js';
import { getLocationFromIndex } from '../../utils/text.js';

export interface CrossPlatformMetadata {
  flutterDetected: boolean;
  expoDetected: boolean;
  appVersion?: string;
}

const SEMVER_CORE_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
const FLUTTER_VERSION_REGEX =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+(\d+))?$/;

const HYGIENE_SCAN_EXTENSIONS = new Set([
  '.dart',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.swift',
  '.m',
  '.kt',
  '.java',
  '.plist',
  '.xml',
  '.json',
  '.yaml',
  '.yml',
]);

const LOCKFILE_NAMES = new Set([
  'package-lock.json',
  'pubspec.lock',
  'yarn.lock',
  'pnpm-lock.yaml',
  'Podfile.lock',
]);

export function runCrossPlatformChecks(
  context: EngineContext,
  config: ReleaseReadinessConfig['mobile']['crossPlatform'],
  platforms: ReleaseReadinessConfig['mobile']['platforms'],
  iosMeta: IosMetadata,
  androidMeta: AndroidMetadata,
): { results: CheckResult[]; meta: CrossPlatformMetadata } {
  const results: CheckResult[] = [];
  const meta: CrossPlatformMetadata = {
    flutterDetected: false,
    expoDetected: false,
  };

  const versionSources: Array<{ source: string; version: string }> = [];
  const platformSet = new Set(platforms);

  // 1. Flutter pubspec.yaml checks
  if (platformSet.has('flutter') && config.checkFlutterPubspec && context.hasFile('pubspec.yaml')) {
    meta.flutterDetected = true;
    const rawPubspec = context.readFile('pubspec.yaml');

    if (!rawPubspec) {
      results.push({
        id: 'MOB-FLUTTER-PUBSPEC',
        category: 'mobile',
        name: 'Flutter pubspec.yaml',
        status: 'fail',
        severity: 'error',
        filePath: 'pubspec.yaml',
        message: 'Failed to read pubspec.yaml.',
        remediation: 'Ensure pubspec.yaml exists and is valid YAML.',
      });
    } else {
      let pubspec: Record<string, unknown> | null = null;
      try {
        const parsed = parseYaml(rawPubspec);
        pubspec = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        results.push({
          id: 'MOB-FLUTTER-PUBSPEC',
          category: 'mobile',
          name: 'Flutter pubspec.yaml Syntax',
          status: 'fail',
          severity: 'error',
          filePath: 'pubspec.yaml',
          message: `Invalid YAML in pubspec.yaml: ${msg}`,
          remediation: 'Fix YAML syntax errors in pubspec.yaml.',
        });
      }

      if (pubspec) {
        const versionStr = typeof pubspec.version === 'string' ? pubspec.version.trim() : '';
        const verMatch = FLUTTER_VERSION_REGEX.exec(versionStr);
        if (!versionStr || !verMatch) {
          results.push({
            id: 'MOB-FLUTTER-VERSION',
            category: 'mobile',
            name: 'Flutter App Version',
            status: 'fail',
            severity: 'error',
            filePath: 'pubspec.yaml',
            message: versionStr
              ? `pubspec.yaml version "${versionStr}" is not valid X.Y.Z[+build] format.`
              : 'Missing "version" field in pubspec.yaml.',
            remediation: 'Set pubspec.yaml version using semantic version + build (e.g. 1.2.3+4).',
          });
        } else {
          const baseVersion = versionStr.split('+')[0] ?? versionStr;
          meta.appVersion = baseVersion;
          versionSources.push({ source: 'pubspec.yaml', version: baseVersion });

          if (!verMatch[4]) {
            results.push({
              id: 'MOB-FLUTTER-VERSION',
              category: 'mobile',
              name: 'Flutter App Version & Build Number',
              status: 'warn',
              severity: 'warning',
              filePath: 'pubspec.yaml',
              message: `pubspec.yaml version "${versionStr}" is missing a "+<buildNumber>" suffix (e.g. "${versionStr}+1").`,
              remediation:
                'Include a build number suffix (+N) in pubspec.yaml so iOS CFBundleVersion and Android versionCode increment cleanly.',
            });
          } else {
            results.push({
              id: 'MOB-FLUTTER-VERSION',
              category: 'mobile',
              name: 'Flutter App Version & Build Number',
              status: 'pass',
              severity: 'info',
              filePath: 'pubspec.yaml',
              message: `Flutter version "${versionStr}" is valid.`,
            });
          }
        }

        if (
          typeof pubspec.description === 'string' &&
          pubspec.description.trim() === 'A new Flutter project.'
        ) {
          results.push({
            id: 'MOB-FLUTTER-DESC',
            category: 'mobile',
            name: 'Flutter Package Description',
            status: 'warn',
            severity: 'warning',
            filePath: 'pubspec.yaml',
            message:
              'pubspec.yaml still contains the default "A new Flutter project." description.',
            remediation: 'Update description in pubspec.yaml to describe your application.',
          });
        }
      }
    }
  }

  // 2. React Native / Expo checks
  if (platformSet.has('expo') && config.checkExpoConfig) {
    const appJson = context.hasFile('app.json')
      ? context.readJson<Record<string, unknown>>('app.json')
      : null;
    const pkgJson = context.hasFile('package.json')
      ? context.readJson<Record<string, unknown>>('package.json')
      : null;
    const pkgDeps =
      pkgJson && typeof pkgJson.dependencies === 'object' && pkgJson.dependencies !== null
        ? (pkgJson.dependencies as Record<string, unknown>)
        : {};
    const hasExpoDep = typeof pkgDeps.expo === 'string';
    const hasAppConfigFile =
      context.hasFile('app.config.json') ||
      context.hasFile('app.config.ts') ||
      context.hasFile('app.config.js');
    const expoObj =
      appJson && typeof appJson.expo === 'object' && appJson.expo !== null
        ? (appJson.expo as Record<string, unknown>)
        : null;

    if (expoObj || hasAppConfigFile || hasExpoDep) {
      meta.expoDetected = true;

      if (expoObj) {
        const expoName = typeof expoObj.name === 'string' ? expoObj.name.trim() : '';
        const expoSlug = typeof expoObj.slug === 'string' ? expoObj.slug.trim() : '';
        const expoVersion = typeof expoObj.version === 'string' ? expoObj.version.trim() : '';

        if (!expoName || !expoSlug || !SEMVER_CORE_REGEX.test(expoVersion)) {
          results.push({
            id: 'MOB-EXPO-META',
            category: 'mobile',
            name: 'Expo App Metadata',
            status: 'fail',
            severity: 'error',
            filePath: 'app.json',
            message:
              'app.json "expo" config must declare non-empty "name", "slug", and SemVer "version".',
            remediation: 'Set expo.name, expo.slug, and expo.version (e.g. 1.0.0) in app.json.',
          });
        } else {
          if (!meta.appVersion) meta.appVersion = expoVersion;
          versionSources.push({ source: 'app.json (expo.version)', version: expoVersion });
          if (typeof pkgJson?.version === 'string' && SEMVER_CORE_REGEX.test(pkgJson.version)) {
            versionSources.push({ source: 'package.json', version: pkgJson.version });
          }

          results.push({
            id: 'MOB-EXPO-META',
            category: 'mobile',
            name: 'Expo App Metadata',
            status: 'pass',
            severity: 'info',
            filePath: 'app.json',
            message: `Expo app "${expoName}" (${expoSlug}) version ${expoVersion} is valid.`,
          });
        }

        // Identifiers
        const iosObj =
          typeof expoObj.ios === 'object' && expoObj.ios !== null
            ? (expoObj.ios as Record<string, unknown>)
            : null;
        const androidObj =
          typeof expoObj.android === 'object' && expoObj.android !== null
            ? (expoObj.android as Record<string, unknown>)
            : null;

        const missingIds: string[] = [];
        const placeholderIds: string[] = [];

        if (platformSet.has('ios')) {
          const bundleId =
            typeof iosObj?.bundleIdentifier === 'string' ? iosObj.bundleIdentifier.trim() : '';
          if (!bundleId) missingIds.push('expo.ios.bundleIdentifier');
          else if (bundleId.startsWith('com.example.')) placeholderIds.push(bundleId);
        }

        if (platformSet.has('android')) {
          const androidPkg =
            typeof androidObj?.package === 'string' ? androidObj.package.trim() : '';
          if (!androidPkg) missingIds.push('expo.android.package');
          else if (androidPkg.startsWith('com.example.')) placeholderIds.push(androidPkg);
        }

        if (missingIds.length > 0 || placeholderIds.length > 0) {
          const parts = [
            missingIds.length > 0 ? `missing: ${missingIds.join(', ')}` : null,
            placeholderIds.length > 0 ? `placeholder: ${placeholderIds.join(', ')}` : null,
          ].filter(Boolean);
          results.push({
            id: 'MOB-EXPO-IDENTIFIERS',
            category: 'mobile',
            name: 'Expo Store Bundle Identifiers',
            status: 'fail',
            severity: 'error',
            filePath: 'app.json',
            message: `Expo store identifier issues in app.json (${parts.join('; ')}).`,
            remediation:
              'Configure production expo.ios.bundleIdentifier and expo.android.package identifiers.',
          });
        } else {
          results.push({
            id: 'MOB-EXPO-IDENTIFIERS',
            category: 'mobile',
            name: 'Expo Store Bundle Identifiers',
            status: 'pass',
            severity: 'info',
            filePath: 'app.json',
            message: 'Expo iOS/Android bundle identifiers are configured.',
          });
        }

        // Expo iOS privacy manifest
        if (platformSet.has('ios')) {
          const hasPrivacyConfig = Boolean(
            iosObj?.privacyManifests && typeof iosObj.privacyManifests === 'object',
          );
          const hasPrivacyFile = context.files.some(
            (f) =>
              f.relativePath === 'PrivacyInfo.xcprivacy' ||
              f.relativePath.endsWith('/PrivacyInfo.xcprivacy'),
          );
          if (!hasPrivacyConfig && !hasPrivacyFile) {
            results.push({
              id: 'MOB-EXPO-PRIVACY',
              category: 'mobile',
              name: 'Expo iOS Privacy Manifest',
              status: 'fail',
              severity: 'error',
              filePath: 'app.json',
              message:
                'Neither expo.ios.privacyManifests in app.json nor PrivacyInfo.xcprivacy was found.',
              remediation:
                'Configure expo.ios.privacyManifests in app.json or commit ios/<App>/PrivacyInfo.xcprivacy.',
            });
          } else {
            results.push({
              id: 'MOB-EXPO-PRIVACY',
              category: 'mobile',
              name: 'Expo iOS Privacy Manifest',
              status: 'pass',
              severity: 'info',
              filePath: 'app.json',
              message: 'Expo iOS privacy manifest configuration detected.',
            });
          }
        }
      }
    }
  }

  // 3. Cross-platform version alignment
  if (config.checkVersionAlignment) {
    if (iosMeta.version) {
      versionSources.push({ source: 'Info.plist', version: iosMeta.version });
    }
    if (androidMeta.versionName) {
      versionSources.push({
        source: 'build.gradle (versionName)',
        version: androidMeta.versionName,
      });
    }

    if (versionSources.length >= 2) {
      const distinct = new Set(versionSources.map((s) => s.version));
      if (distinct.size > 1) {
        const detailStr = versionSources.map((s) => `${s.source}=${s.version}`).join(', ');
        results.push({
          id: 'MOB-VERSION-ALIGN',
          category: 'mobile',
          name: 'Cross-Platform Version Alignment',
          status: 'fail',
          severity: 'error',
          message: `App versions do not match across mobile configs (${detailStr}).`,
          remediation:
            'Align version numbers across pubspec.yaml, app.json, Info.plist, and Android Gradle.',
        });
      } else {
        results.push({
          id: 'MOB-VERSION-ALIGN',
          category: 'mobile',
          name: 'Cross-Platform Version Alignment',
          status: 'pass',
          severity: 'info',
          message: `Version "${versionSources[0]?.version}" is aligned across ${versionSources.length} mobile config sources.`,
        });
      }
    }
  }

  // 4. Test keys and local/emulator URLs in app files
  const anyDetected =
    meta.flutterDetected || meta.expoDetected || iosMeta.detected || androidMeta.detected;

  if (config.disallowTestKeysAndLocalEndpoints && anyDetected) {
    const testKeyRegex = /\bpk_test_[0-9a-zA-Z]{24,}\b/g;
    const localUrlRegex = /\bhttp:\/\/(?:localhost|127\.0\.0\.1|10\.0\.2\.2)(?::\d+)?/gi;
    let foundHygieneIssue = false;

    for (const file of context.files) {
      const rel = file.relativePath;
      const baseName = rel.split('/').pop() ?? rel;
      if (LOCKFILE_NAMES.has(baseName) || rel.endsWith('.lock')) continue;
      if (!HYGIENE_SCAN_EXTENSIONS.has(file.extension)) continue;
      if (config.excludePaths.some((pat) => matchesPattern(rel, pat))) continue;

      const content = context.readFile(rel);
      if (!content) continue;

      testKeyRegex.lastIndex = 0;
      let keyMatch: RegExpExecArray | null;
      while ((keyMatch = testKeyRegex.exec(content)) !== null) {
        foundHygieneIssue = true;
        const loc = getLocationFromIndex(content, keyMatch.index);
        const masked = redactSecret(keyMatch[0]);
        results.push({
          id: 'MOB-RELEASE-TEST-KEY',
          category: 'mobile',
          name: 'Test Billing Key in Mobile Source',
          status: 'fail',
          severity: 'error',
          filePath: rel,
          line: loc.line,
          column: loc.column,
          message: `Test publishable key (${masked}) detected in "${rel}" on line ${loc.line}.`,
          remediation:
            'Use environment/build-time configuration for live keys in release builds instead of hardcoding pk_test_ keys.',
        });
      }

      localUrlRegex.lastIndex = 0;
      const urlMatch = localUrlRegex.exec(content);
      if (urlMatch) {
        foundHygieneIssue = true;
        const loc = getLocationFromIndex(content, urlMatch.index);
        results.push({
          id: 'MOB-RELEASE-LOCAL-URL',
          category: 'mobile',
          name: 'Hardcoded Local/Emulator Endpoint',
          status: 'warn',
          severity: 'warning',
          filePath: rel,
          line: loc.line,
          column: loc.column,
          message: `Hardcoded local/emulator HTTP URL "${urlMatch[0]}" found in "${rel}" on line ${loc.line}.`,
          remediation:
            'Replace hardcoded localhost/127.0.0.1/10.0.2.2 URLs with configurable HTTPS production endpoints.',
        });
      }
    }

    if (!foundHygieneIssue) {
      results.push({
        id: 'MOB-RELEASE-HYGIENE-PASS',
        category: 'mobile',
        name: 'Mobile Release Key & Endpoint Hygiene',
        status: 'pass',
        severity: 'info',
        message: 'No hardcoded test billing keys or local/emulator HTTP endpoints were detected.',
      });
    }
  }

  return { results, meta };
}
