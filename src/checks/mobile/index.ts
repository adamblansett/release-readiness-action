import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
import { runIosChecks, type IosMetadata } from './ios.js';
import { runAndroidChecks, type AndroidMetadata } from './android.js';
import { runCrossPlatformChecks, type CrossPlatformMetadata } from './cross-platform.js';
import { runStoreComplianceChecks } from './store-compliance.js';

export type { IosMetadata, AndroidMetadata, CrossPlatformMetadata };
export { runIosChecks, runAndroidChecks, runCrossPlatformChecks, runStoreComplianceChecks };

export function runMobileChecks(
  context: EngineContext,
  config: ReleaseReadinessConfig['mobile'],
): CheckResult[] {
  if (!config.enabled) {
    return [];
  }

  const results: CheckResult[] = [];
  const platformSet = new Set(config.platforms);

  const iosRes = platformSet.has('ios')
    ? runIosChecks(context, config.ios)
    : { results: [], meta: { detected: false } as IosMetadata };
  results.push(...iosRes.results);

  const androidRes = platformSet.has('android')
    ? runAndroidChecks(context, config.android)
    : { results: [], meta: { detected: false } as AndroidMetadata };
  results.push(...androidRes.results);

  const crossRes = runCrossPlatformChecks(
    context,
    config.crossPlatform,
    config.platforms,
    iosRes.meta,
    androidRes.meta,
  );
  results.push(...crossRes.results);

  const projectDetected =
    iosRes.meta.detected ||
    androidRes.meta.detected ||
    crossRes.meta.flutterDetected ||
    crossRes.meta.expoDetected;

  const storeResults = runStoreComplianceChecks(
    context,
    config.storeCompliance,
    config.crossPlatform.excludePaths,
    projectDetected,
  );
  results.push(...storeResults);

  if (!projectDetected && storeResults.length === 0) {
    results.push({
      id: 'MOB-NO-PROJECT',
      category: 'mobile',
      name: 'Mobile Project Detection',
      status: 'warn',
      severity: 'warning',
      message:
        'Mobile compliance checks were enabled, but no iOS, Android, Flutter, or Expo project structure was detected.',
      remediation:
        'Disable mobile checks (check-mobile: false) for non-mobile repositories, or set working-directory / custom manifest paths.',
    });
  }

  return results;
}
