import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
export interface IosMetadata {
    detected: boolean;
    version?: string;
    buildNumber?: string;
    bundleId?: string;
}
export declare function runIosChecks(context: EngineContext, config: ReleaseReadinessConfig['mobile']['ios']): {
    results: CheckResult[];
    meta: IosMetadata;
};
