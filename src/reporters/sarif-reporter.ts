import { PACKAGE_VERSION } from '../version.js';
import type { CheckResult, ReadinessReport } from '../types/index.js';

function mapSarifLevel(result: CheckResult): 'error' | 'warning' | 'note' {
  if (result.severity === 'error') return 'error';
  if (result.severity === 'warning') return 'warning';
  return 'note';
}

export function formatSarifReport(report: ReadinessReport, space = 2): string {
  const actionable = report.results.filter((r) => r.status === 'fail' || r.status === 'warn');

  const rulesMap = new Map<string, Record<string, unknown>>();
  for (const r of actionable) {
    if (!rulesMap.has(r.id)) {
      rulesMap.set(r.id, {
        id: r.id,
        name: r.name,
        shortDescription: { text: r.name },
        fullDescription: { text: r.remediation || r.message },
        defaultConfiguration: { level: mapSarifLevel(r) },
        properties: { category: r.category },
      });
    }
  }

  const sarifResults = actionable.map((r) => ({
    ruleId: r.id,
    level: mapSarifLevel(r),
    message: {
      text: r.remediation ? `${r.message} Remediation: ${r.remediation}` : r.message,
    },
    locations: [
      {
        physicalLocation: {
          artifactLocation: {
            uri: (r.filePath || 'package.json').replaceAll('\\', '/'),
          },
          ...(r.line
            ? {
                region: {
                  startLine: r.line,
                  ...(r.column ? { startColumn: r.column } : {}),
                },
              }
            : {}),
        },
      },
    ],
  }));

  const sarif = {
    $schema:
      'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/Schemata/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'release-readiness-action',
            version: PACKAGE_VERSION,
            informationUri: 'https://github.com/adamblansett/release-readiness-action',
            rules: Array.from(rulesMap.values()),
          },
        },
        results: sarifResults,
      },
    ],
  };

  return JSON.stringify(sarif, null, space);
}
