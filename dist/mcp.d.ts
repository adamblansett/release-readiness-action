export declare const MCP_PROTOCOL_VERSION = "2024-11-05";
export declare const SERVER_INFO: {
    name: string;
    version: string;
};
export interface JsonRpcRequest {
    jsonrpc?: string;
    id?: string | number | null;
    method: string;
    params?: Record<string, unknown>;
}
export interface JsonRpcResponse {
    jsonrpc: '2.0';
    id: string | number | null;
    result?: unknown;
    error?: {
        code: number;
        message: string;
    };
}
export declare const MCP_TOOLS: readonly [{
    readonly name: "check_release_readiness";
    readonly description: "Evaluate a repository for release-readiness across structure, documentation, package metadata, scripts, secrets, dependencies, and optional mobile store compliance.";
    readonly inputSchema: {
        readonly type: "object";
        readonly properties: {
            readonly cwd: {
                readonly type: "string";
                readonly description: "Repository directory path (defaults to \".\").";
            };
            readonly configPath: {
                readonly type: "string";
                readonly description: "Optional path to .release-readiness.yml/.json.";
            };
            readonly failOn: {
                readonly type: "string";
                readonly enum: readonly ["error", "warning", "never"];
            };
            readonly checkSecrets: {
                readonly type: "boolean";
            };
            readonly mobile: {
                readonly type: "boolean";
                readonly description: "Enable opt-in iOS/Android/Flutter/Expo checks.";
            };
        };
    };
}, {
    readonly name: "scan_repo_secrets";
    readonly description: "Run the zero-leak local secret scanner across a repository directory and return redacted findings.";
    readonly inputSchema: {
        readonly type: "object";
        readonly properties: {
            readonly cwd: {
                readonly type: "string";
                readonly description: "Repository directory path to scan (defaults to \".\").";
            };
            readonly maxFileSizeKb: {
                readonly type: "number";
                readonly description: "Skip files larger than this KB cap.";
            };
        };
    };
}, {
    readonly name: "generate_sarif_report";
    readonly description: "Evaluate a repository and render findings as SARIF v2.1.0 JSON for GitHub Code Scanning.";
    readonly inputSchema: {
        readonly type: "object";
        readonly properties: {
            readonly cwd: {
                readonly type: "string";
                readonly description: "Repository directory path (defaults to \".\").";
            };
            readonly configPath: {
                readonly type: "string";
            };
        };
    };
}];
export declare function handleMcpRequest(req: JsonRpcRequest): Promise<JsonRpcResponse | null>;
export declare function startMcpServer(): void;
