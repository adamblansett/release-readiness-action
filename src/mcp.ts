import { resolve } from 'node:path';
import { loadConfig } from './config/loader.js';
import type { RawReleaseReadinessConfig } from './config/schema.js';
import { ReleaseReadinessEngine } from './core/engine.js';
import { formatSarifReport } from './reporters/sarif-reporter.js';
import { FileCollector } from './scanners/file-collector.js';
import { SecretScanner } from './scanners/secret-scanner.js';
import { PACKAGE_VERSION } from './version.js';

export const MCP_PROTOCOL_VERSION = '2024-11-05';
export const SERVER_INFO = {
  name: 'release-readiness-action',
  version: PACKAGE_VERSION,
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
  error?: { code: number; message: string };
}

export const MCP_TOOLS = [
  {
    name: 'check_release_readiness',
    description:
      'Evaluate a repository for release-readiness across structure, documentation, package metadata, scripts, secrets, dependencies, and optional mobile store compliance.',
    inputSchema: {
      type: 'object',
      properties: {
        cwd: { type: 'string', description: 'Repository directory path (defaults to ".").' },
        configPath: {
          type: 'string',
          description: 'Optional path to .release-readiness.yml/.json.',
        },
        failOn: { type: 'string', enum: ['error', 'warning', 'never'] },
        checkSecrets: { type: 'boolean' },
        mobile: { type: 'boolean', description: 'Enable opt-in iOS/Android/Flutter/Expo checks.' },
      },
    },
  },
  {
    name: 'scan_repo_secrets',
    description:
      'Run the zero-leak local secret scanner across a repository directory and return redacted findings.',
    inputSchema: {
      type: 'object',
      properties: {
        cwd: {
          type: 'string',
          description: 'Repository directory path to scan (defaults to ".").',
        },
        maxFileSizeKb: { type: 'number', description: 'Skip files larger than this KB cap.' },
      },
    },
  },
  {
    name: 'generate_sarif_report',
    description:
      'Evaluate a repository and render findings as SARIF v2.1.0 JSON for GitHub Code Scanning.',
    inputSchema: {
      type: 'object',
      properties: {
        cwd: { type: 'string', description: 'Repository directory path (defaults to ".").' },
        configPath: { type: 'string' },
      },
    },
  },
] as const;

async function runEngine(args: Record<string, unknown>) {
  const cwd =
    typeof args.cwd === 'string' && args.cwd.trim() ? resolve(args.cwd.trim()) : resolve('.');
  const overrides: Partial<RawReleaseReadinessConfig> = {};
  if (typeof args.failOn === 'string') {
    overrides.failOn = args.failOn as RawReleaseReadinessConfig['failOn'];
  }
  if (typeof args.checkSecrets === 'boolean') {
    overrides.secrets = { enabled: args.checkSecrets };
  }
  if (typeof args.mobile === 'boolean') {
    overrides.mobile = { enabled: args.mobile };
  }
  const { config } = loadConfig({
    cwd,
    configPath: typeof args.configPath === 'string' ? args.configPath : undefined,
    overrides,
  });
  const engine = new ReleaseReadinessEngine(config);
  return await engine.evaluate();
}

async function executeTool(
  toolName: string,
  args: Record<string, unknown>,
): Promise<{ isError?: boolean; content: Array<{ type: 'text'; text: string }> }> {
  if (toolName === 'check_release_readiness') {
    const report = await runEngine(args);
    return { content: [{ type: 'text', text: JSON.stringify(report, null, 2) }] };
  }

  if (toolName === 'scan_repo_secrets') {
    const cwd =
      typeof args.cwd === 'string' && args.cwd.trim() ? resolve(args.cwd.trim()) : resolve('.');
    const { config } = loadConfig({ cwd });
    const collector = new FileCollector({
      workingDirectory: cwd,
      excludePatterns: config.secrets.excludePaths,
      maxFileSizeKb:
        typeof args.maxFileSizeKb === 'number' ? args.maxFileSizeKb : config.secrets.maxFileSizeKb,
    });
    const context = collector.createContext();
    const scanner = new SecretScanner({ ...config.secrets, enabled: true });
    const results = scanner.scan(context);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ directory: cwd, checks: results }, null, 2),
        },
      ],
    };
  }

  if (toolName === 'generate_sarif_report') {
    const report = await runEngine(args);
    return { content: [{ type: 'text', text: formatSarifReport(report) }] };
  }

  throw new Error(`Unknown tool: ${toolName}`);
}

export async function handleMcpRequest(req: JsonRpcRequest): Promise<JsonRpcResponse | null> {
  const { id, method, params } = req;
  if (method === 'notifications/initialized' || method === '$/cancelRequest') {
    return null;
  }
  const rpcId = id ?? null;
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: rpcId,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    };
  }
  if (method === 'ping') {
    return { jsonrpc: '2.0', id: rpcId, result: {} };
  }
  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id: rpcId, result: { tools: MCP_TOOLS } };
  }
  if (method === 'tools/call') {
    const toolName = String(params?.name ?? '');
    const args = (params?.arguments ?? {}) as Record<string, unknown>;
    try {
      const result = await executeTool(toolName, args);
      return { jsonrpc: '2.0', id: rpcId, result };
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Unknown tool:')) {
        return { jsonrpc: '2.0', id: rpcId, error: { code: -32601, message: err.message } };
      }
      return {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          isError: true,
          content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
        },
      };
    }
  }
  if (id === undefined) return null;
  return {
    jsonrpc: '2.0',
    id: rpcId,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

export function startMcpServer(): void {
  let buffer = Buffer.alloc(0);

  const dispatchMessage = (rawJson: string): void => {
    try {
      const req = JSON.parse(rawJson) as JsonRpcRequest;
      void handleMcpRequest(req).then((res) => {
        if (res) process.stdout.write(`${JSON.stringify(res)}\n`);
      });
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`,
      );
    }
  };

  process.stdin.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const asText = buffer.toString('utf-8');
      if (asText.startsWith('Content-Length:')) {
        const headerEnd = buffer.indexOf('\r\n\r\n');
        const altEnd = headerEnd === -1 ? buffer.indexOf('\n\n') : headerEnd;
        const sepLen = headerEnd !== -1 ? 4 : 2;
        if (altEnd === -1) break;
        const header = buffer.subarray(0, altEnd).toString('utf-8');
        const match = /Content-Length:\s*(\d+)/i.exec(header);
        if (!match?.[1]) {
          buffer = buffer.subarray(altEnd + sepLen);
          continue;
        }
        const length = parseInt(match[1], 10);
        const total = altEnd + sepLen + length;
        if (buffer.length < total) break;
        const body = buffer.subarray(altEnd + sepLen, total).toString('utf-8');
        buffer = buffer.subarray(total);
        dispatchMessage(body);
      } else {
        const nlIdx = buffer.indexOf('\n');
        if (nlIdx === -1) break;
        const line = buffer.subarray(0, nlIdx).toString('utf-8').trim();
        buffer = buffer.subarray(nlIdx + 1);
        if (line) dispatchMessage(line);
      }
    }
  });
}
