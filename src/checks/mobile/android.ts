import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
import { getLocationFromIndex } from '../../utils/text.js';

export interface AndroidMetadata {
  detected: boolean;
  versionName?: string;
  versionCode?: string;
  applicationId?: string;
}

const ANDROID_EXCLUDED_PATH_REGEX = /(?:^|\/)(?:build|\.gradle|androidTest|test)\//i;

function isExcludedAndroidPath(relPath: string): boolean {
  return ANDROID_EXCLUDED_PATH_REGEX.test(relPath);
}

function maskPreservingNewlines(match: string): string {
  return match.replace(/[^\n]/g, ' ');
}

function stripXmlComments(content: string): string {
  return content.replace(/<!--[\s\S]*?-->/g, maskPreservingNewlines);
}

function stripGradleComments(content: string): string {
  return content
    .replace(/\/\*[\s\S]*?\*\//g, maskPreservingNewlines)
    .replace(/(^|[\s;])\/\/[^\n]*/gm, (_m, prefix: string) => prefix);
}

function findManifestPath(context: EngineContext, configuredPath?: string): string | undefined {
  if (configuredPath) {
    return context.hasFile(configuredPath) ? configuredPath : undefined;
  }

  const preferred = [
    'android/app/src/main/AndroidManifest.xml',
    'app/src/main/AndroidManifest.xml',
  ];
  for (const cand of preferred) {
    if (context.hasFile(cand)) return cand;
  }

  return context.files
    .map((f) => f.relativePath)
    .find((p) => !isExcludedAndroidPath(p) && p.endsWith('src/main/AndroidManifest.xml'));
}

function findGradlePath(context: EngineContext, configuredPath?: string): string | undefined {
  if (configuredPath) {
    return context.hasFile(configuredPath) ? configuredPath : undefined;
  }

  const preferred = [
    'android/app/build.gradle.kts',
    'android/app/build.gradle',
    'app/build.gradle.kts',
    'app/build.gradle',
  ];
  for (const cand of preferred) {
    if (context.hasFile(cand)) return cand;
  }

  return undefined;
}

export function runAndroidChecks(
  context: EngineContext,
  config: ReleaseReadinessConfig['mobile']['android'],
): { results: CheckResult[]; meta: AndroidMetadata } {
  if (!config.enabled) {
    return { results: [], meta: { detected: false } };
  }

  const manifestPath = findManifestPath(context, config.manifestPath);
  const gradlePath = findGradlePath(context, config.gradlePath);

  if (!manifestPath && !gradlePath && !config.manifestPath && !config.gradlePath) {
    return { results: [], meta: { detected: false } };
  }

  const results: CheckResult[] = [];
  const meta: AndroidMetadata = { detected: true };

  if (config.manifestPath && !manifestPath) {
    results.push({
      id: 'MOB-ANDROID-MANIFEST-MISSING',
      category: 'mobile',
      name: 'AndroidManifest.xml Presence',
      status: 'fail',
      severity: 'error',
      filePath: config.manifestPath,
      message: `Configured AndroidManifest.xml was not found at "${config.manifestPath}".`,
      remediation: 'Check mobile.android.manifestPath or restore AndroidManifest.xml.',
    });
  }

  if (config.gradlePath && !gradlePath) {
    results.push({
      id: 'MOB-ANDROID-GRADLE-MISSING',
      category: 'mobile',
      name: 'Android App Gradle File Presence',
      status: 'fail',
      severity: 'error',
      filePath: config.gradlePath,
      message: `Configured Android build.gradle file was not found at "${config.gradlePath}".`,
      remediation: 'Check mobile.android.gradlePath or restore the app-level build.gradle(.kts).',
    });
  }

  // 1. AndroidManifest.xml checks
  if (manifestPath) {
    const rawManifest = context.readFile(manifestPath);
    if (!rawManifest) {
      results.push({
        id: 'MOB-ANDROID-MANIFEST-READ',
        category: 'mobile',
        name: 'AndroidManifest.xml Readability',
        status: 'fail',
        severity: 'error',
        filePath: manifestPath,
        message: `Unable to read AndroidManifest.xml at "${manifestPath}".`,
        remediation: 'Ensure AndroidManifest.xml is readable UTF-8 XML.',
      });
    } else {
      const manifest = stripXmlComments(rawManifest);

      // Debuggable
      if (config.disallowDebuggable) {
        const dbgMatch = /android:debuggable\s*=\s*["']true["']/i.exec(manifest);
        if (dbgMatch) {
          const loc = getLocationFromIndex(rawManifest, dbgMatch.index);
          results.push({
            id: 'MOB-ANDROID-DEBUGGABLE',
            category: 'mobile',
            name: 'Android Debuggable Flag',
            status: 'fail',
            severity: 'error',
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `android:debuggable="true" is set in "${manifestPath}" on line ${loc.line}.`,
            remediation:
              'Remove android:debuggable="true" from AndroidManifest.xml; Google Play rejects debuggable release builds.',
          });
        } else {
          results.push({
            id: 'MOB-ANDROID-DEBUGGABLE',
            category: 'mobile',
            name: 'Android Debuggable Flag',
            status: 'pass',
            severity: 'info',
            filePath: manifestPath,
            message: 'android:debuggable="true" is not set in AndroidManifest.xml.',
          });
        }
      }

      // Cleartext traffic
      if (config.disallowCleartextTraffic) {
        const clearMatch = /android:usesCleartextTraffic\s*=\s*["']true["']/i.exec(manifest);
        if (clearMatch) {
          const loc = getLocationFromIndex(rawManifest, clearMatch.index);
          results.push({
            id: 'MOB-ANDROID-CLEARTEXT',
            category: 'mobile',
            name: 'Android Cleartext Network Traffic',
            status: 'fail',
            severity: 'error',
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `android:usesCleartextTraffic="true" is enabled in "${manifestPath}" on line ${loc.line}.`,
            remediation:
              'Remove android:usesCleartextTraffic="true" or enforce HTTPS via network_security_config.xml.',
          });
        } else {
          results.push({
            id: 'MOB-ANDROID-CLEARTEXT',
            category: 'mobile',
            name: 'Android Cleartext Network Traffic',
            status: 'pass',
            severity: 'info',
            filePath: manifestPath,
            message: 'android:usesCleartextTraffic="true" is not set in AndroidManifest.xml.',
          });
        }
      }

      // allowBackup
      if (config.disallowAllowBackup) {
        const backupMatch = /android:allowBackup\s*=\s*["']true["']/i.exec(manifest);
        if (backupMatch) {
          const loc = getLocationFromIndex(rawManifest, backupMatch.index);
          results.push({
            id: 'MOB-ANDROID-BACKUP',
            category: 'mobile',
            name: 'Android Auto Backup Setting',
            status: 'warn',
            severity: 'warning',
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `android:allowBackup="true" is set in "${manifestPath}" on line ${loc.line}.`,
            remediation:
              'Set android:allowBackup="false" or configure dataExtractionRules to protect sensitive local storage.',
          });
        }
      }

      // Permissions
      const permRegex =
        /<uses-permission(?:-sdk-23)?\b[^>]*\bandroid:name\s*=\s*["']([^"']+)["'][^>]*>/g;
      const forbiddenSet = new Set(config.forbiddenPermissions);
      const allowedSet = config.allowedPermissions ? new Set(config.allowedPermissions) : null;
      let permMatch: RegExpExecArray | null;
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
            id: `MOB-ANDROID-FORBIDDEN-PERM-${permName.replace(/[^a-zA-Z0-9]/g, '_')}`,
            category: 'mobile',
            name: `Forbidden Android Permission: ${permName}`,
            status: 'fail',
            severity: 'error',
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `Forbidden or high-risk permission "${permName}" declared in "${manifestPath}" on line ${loc.line}.`,
            remediation: `Remove "${permName}" unless Google Play policy review explicitly requires and approves it.`,
          });
          continue;
        }

        if (allowedSet && !allowedSet.has(permName)) {
          hasPermFailure = true;
          results.push({
            id: `MOB-ANDROID-UNAPPROVED-PERM-${permName.replace(/[^a-zA-Z0-9]/g, '_')}`,
            category: 'mobile',
            name: `Unapproved Android Permission: ${permName}`,
            status: 'fail',
            severity: 'error',
            filePath: manifestPath,
            line: loc.line,
            column: loc.column,
            message: `Permission "${permName}" in "${manifestPath}" on line ${loc.line} is not in mobile.android.allowedPermissions.`,
            remediation: `Remove "${permName}" or add it to mobile.android.allowedPermissions after review.`,
          });
        }
      }

      if (!hasPermFailure) {
        results.push({
          id: 'MOB-ANDROID-PERMISSIONS',
          category: 'mobile',
          name: 'Android Manifest Permissions',
          status: 'pass',
          severity: 'info',
          filePath: manifestPath,
          message: `Validated ${permCount} Android permission declaration(s) in "${manifestPath}".`,
        });
      }
    }
  }

  // 2. Gradle checks
  if (gradlePath) {
    const rawGradle = context.readFile(gradlePath);
    if (rawGradle) {
      const gradle = stripGradleComments(rawGradle);
      const isLibrary = /com\.android\.library/.test(gradle);

      // Extract literal versionName & versionCode
      const verNameMatch = /\bversionName\s*(?:=|\s)\s*["']([^"']+)["']/.exec(gradle);
      if (verNameMatch?.[1] && !verNameMatch[1].includes('$')) {
        meta.versionName = verNameMatch[1].trim();
      }
      const verCodeMatch = /\bversionCode\s*(?:=|\s)\s*(\d+)\b/.exec(gradle);
      if (verCodeMatch?.[1]) {
        meta.versionCode = verCodeMatch[1];
      }

      // targetSdk
      const targetMatch = /\btargetSdk(?:Version)?\s*(?:=|\s)\s*([^\s/\n]+)/.exec(gradle);
      if (targetMatch?.[1]) {
        const rawTarget = targetMatch[1].trim();
        if (/^\d+$/.test(rawTarget)) {
          const targetNum = Number(rawTarget);
          const loc = getLocationFromIndex(rawGradle, targetMatch.index);
          if (targetNum < config.minTargetSdk) {
            results.push({
              id: 'MOB-ANDROID-TARGET-SDK',
              category: 'mobile',
              name: 'Android Target SDK Version',
              status: 'fail',
              severity: 'error',
              filePath: gradlePath,
              line: loc.line,
              column: loc.column,
              message: `Android targetSdk (${targetNum}) in "${gradlePath}" is below required minimum ${config.minTargetSdk}.`,
              remediation: `Update targetSdk to at least ${config.minTargetSdk} to satisfy Google Play target API requirements.`,
            });
          } else {
            results.push({
              id: 'MOB-ANDROID-TARGET-SDK',
              category: 'mobile',
              name: 'Android Target SDK Version',
              status: 'pass',
              severity: 'info',
              filePath: gradlePath,
              message: `Android targetSdk (${targetNum}) meets minimum ${config.minTargetSdk}.`,
            });
          }
        } else {
          results.push({
            id: 'MOB-ANDROID-TARGET-SDK',
            category: 'mobile',
            name: 'Android Target SDK Version',
            status: 'pass',
            severity: 'info',
            filePath: gradlePath,
            message: `Android targetSdk uses managed reference "${rawTarget}".`,
          });
        }
      }

      // minSdk
      if (config.minSdk !== undefined) {
        const minMatch = /\bminSdk(?:Version)?\s*(?:=|\s)\s*([^\s/\n]+)/.exec(gradle);
        if (minMatch?.[1] && /^\d+$/.test(minMatch[1].trim())) {
          const minNum = Number(minMatch[1].trim());
          const loc = getLocationFromIndex(rawGradle, minMatch.index);
          if (minNum < config.minSdk) {
            results.push({
              id: 'MOB-ANDROID-MIN-SDK',
              category: 'mobile',
              name: 'Android Min SDK Version',
              status: 'fail',
              severity: 'error',
              filePath: gradlePath,
              line: loc.line,
              column: loc.column,
              message: `Android minSdk (${minNum}) in "${gradlePath}" is below configured minimum ${config.minSdk}.`,
              remediation: `Raise minSdk to at least ${config.minSdk} in "${gradlePath}".`,
            });
          } else {
            results.push({
              id: 'MOB-ANDROID-MIN-SDK',
              category: 'mobile',
              name: 'Android Min SDK Version',
              status: 'pass',
              severity: 'info',
              filePath: gradlePath,
              message: `Android minSdk (${minNum}) meets configured minimum ${config.minSdk}.`,
            });
          }
        }
      }

      // applicationId
      if (!isLibrary) {
        const appIdMatch = /\bapplicationId\s*(?:=|\s)\s*["']([^"']+)["']/.exec(gradle);
        if (!appIdMatch?.[1]) {
          results.push({
            id: 'MOB-ANDROID-APP-ID',
            category: 'mobile',
            name: 'Android Application ID',
            status: 'fail',
            severity: 'error',
            filePath: gradlePath,
            message: `Missing applicationId in "${gradlePath}".`,
            remediation: 'Declare a production applicationId in defaultConfig.',
          });
        } else {
          const appId = appIdMatch[1].trim();
          meta.applicationId = appId;
          const loc = getLocationFromIndex(rawGradle, appIdMatch.index);
          if (appId.startsWith('com.example.')) {
            results.push({
              id: 'MOB-ANDROID-APP-ID',
              category: 'mobile',
              name: 'Android Application ID',
              status: 'fail',
              severity: 'error',
              filePath: gradlePath,
              line: loc.line,
              column: loc.column,
              message: `Placeholder applicationId "${appId}" detected in "${gradlePath}" on line ${loc.line}.`,
              remediation:
                'Replace the com.example.* placeholder with your production reverse-domain applicationId.',
            });
          } else {
            results.push({
              id: 'MOB-ANDROID-APP-ID',
              category: 'mobile',
              name: 'Android Application ID',
              status: 'pass',
              severity: 'info',
              filePath: gradlePath,
              message: `Android applicationId "${appId}" is configured.`,
            });
          }
        }
      }

      // Hardcoded signing secrets
      if (config.disallowHardcodedSigningSecrets) {
        const signingRegex = /\b(storePassword|keyPassword)\s*(?:=|\s)\s*["']([^"']+)["']/g;
        let sigMatch: RegExpExecArray | null;
        let hasSigningIssue = false;

        while ((sigMatch = signingRegex.exec(gradle)) !== null) {
          const field = sigMatch[1] ?? 'storePassword';
          const value = (sigMatch[2] ?? '').trim();
          if (value.length === 0) continue;

          hasSigningIssue = true;
          const loc = getLocationFromIndex(rawGradle, sigMatch.index);
          results.push({
            id: 'MOB-ANDROID-SIGNING-SECRET',
            category: 'mobile',
            name: 'Android Signing Credential Hygiene',
            status: 'fail',
            severity: 'error',
            filePath: gradlePath,
            line: loc.line,
            column: loc.column,
            message: `Hardcoded "${field}" literal detected in "${gradlePath}" on line ${loc.line}.`,
            remediation:
              'Load Android signing passwords from environment variables or an untracked key.properties file instead of committing literals.',
          });
        }

        if (!hasSigningIssue) {
          results.push({
            id: 'MOB-ANDROID-SIGNING-SECRET',
            category: 'mobile',
            name: 'Android Signing Credential Hygiene',
            status: 'pass',
            severity: 'info',
            filePath: gradlePath,
            message: 'No hardcoded signing passwords detected in Gradle configuration.',
          });
        }
      }
    }
  }

  return { results, meta };
}
