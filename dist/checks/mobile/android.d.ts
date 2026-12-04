import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
export interface AndroidMetadata {
    detected: boolean;
    versionName?: string;
    versionCode?: string;
    applicationId?: string;
}
export declare function runAndroidChecks(context: EngineContext, config: ReleaseReadinessConfig['mobile']['android']): {
    results: CheckResult[];
    meta: AndroidMetadata;
};
