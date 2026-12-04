import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
export declare function runStoreComplianceChecks(context: EngineContext, config: ReleaseReadinessConfig['mobile']['storeCompliance'], excludePaths: string[], projectDetected: boolean): CheckResult[];
