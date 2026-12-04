import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
import type { IosMetadata } from './ios.js';
import type { AndroidMetadata } from './android.js';
export interface CrossPlatformMetadata {
    flutterDetected: boolean;
    expoDetected: boolean;
    appVersion?: string;
}
export declare function runCrossPlatformChecks(context: EngineContext, config: ReleaseReadinessConfig['mobile']['crossPlatform'], platforms: ReleaseReadinessConfig['mobile']['platforms'], iosMeta: IosMetadata, androidMeta: AndroidMetadata): {
    results: CheckResult[];
    meta: CrossPlatformMetadata;
};
