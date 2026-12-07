import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { handleMcpRequest, MCP_PROTOCOL_VERSION, SERVER_INFO } from '../src/mcp.js';

describe('release-readiness-action MCP server', () => {
  it('handles initialize and tools/list', async () => {
    const init = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(init?.result).toEqual({
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: SERVER_INFO,
    });

    const list = await handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const tools = (list?.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.map((t) => t.name)).toEqual([
      'check_release_readiness',
      'scan_repo_secrets',
      'generate_sarif_report',
    ]);
  });

  it('scans repo secrets (redacted) and outputs SARIF v2.1.0 via tools/call', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rr-mcp-'));
    try {
      const dummyStripe = ['sk', 'live', 'TEST000000000000000000000000'].join('_');
      writeFileSync(
        join(dir, 'package.json'),
        JSON.stringify({ name: 'sample-pkg', version: '1.0.0' }),
        'utf-8',
      );
      writeFileSync(join(dir, 'README.md'), '# Sample Repo\n', 'utf-8');
      writeFileSync(join(dir, 'LICENSE'), 'MIT License\n', 'utf-8');
      writeFileSync(join(dir, 'config.ts'), `export const KEY = '${dummyStripe}';\n`, 'utf-8');

      const scanRes = await handleMcpRequest({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'scan_repo_secrets', arguments: { cwd: dir } },
      });
      const scanPayload = JSON.parse(
        ((scanRes?.result as { content: Array<{ text: string }> }).content[0] as { text: string })
          .text,
      );
      expect(scanPayload.checks.some((c: { status: string }) => c.status === 'fail')).toBe(true);

      const sarifRes = await handleMcpRequest({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'generate_sarif_report', arguments: { cwd: dir } },
      });
      const sarif = JSON.parse(
        ((sarifRes?.result as { content: Array<{ text: string }> }).content[0] as { text: string })
          .text,
      );
      expect(sarif.version).toBe('2.1.0');
      expect(Array.isArray(sarif.runs)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
