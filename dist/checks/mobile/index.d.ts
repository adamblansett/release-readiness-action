import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
import { runIosChecks, type IosMetadata } from './ios.js';
import { runAndroidChecks, type AndroidMetadata } from './android.js';
import { runCrossPlatformChecks, type CrossPlatformMetadata } from './cross-platform.js';
import { runStoreComplianceChecks } from './store-compliance.js';
export type { IosMetadata, AndroidMetadata, CrossPlatformMetadata };
export { runIosChecks, runAndroidChecks, runCrossPlatformChecks, runStoreComplianceChecks };
export declare function runMobileChecks(context: EngineContext, config: ReleaseReadinessConfig['mobile']): CheckResult[];
