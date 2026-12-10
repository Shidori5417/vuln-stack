import type { Dependency } from '@vulnstack/core/meta';
import type { JsonReport } from '@vulnstack/core/report';

const parser: Dependency = {
  ecosystem: 'npm',
  name: '@example-demo/parser',
  version: '1.2.0',
  isDirect: false,
  sourceFile: 'package-lock.json',
  confidence: 'high',
  scope: 'prod',
};

export const exampleReport: JsonReport = {
  schemaVersion: 1,
  tool: { name: 'vulnstack', version: 'example' },
  startedAt: '2026-01-01T00:00:00.000Z',
  durationMs: 0,
  subprojects: [
    {
      path: '.',
      ecosystem: 'npm',
      root: 'example-app',
      dependencies: [
        { ...parser, name: '@example-demo/client', version: '2.0.0', isDirect: true },
        parser,
      ],
      warnings: [],
    },
  ],
  findings: [
    {
      fingerprint: '.|npm|@example-demo/parser|DEMO-001',
      subproject: '.',
      dependency: parser,
      chain: ['example-app', '@example-demo/client', parser.name],
      pathCount: 1,
      vulnerability: {
        id: 'DEMO-001',
        aliases: ['DEMO-001'],
        summary: 'Example advisory for a transitive dependency',
        details:
          'This fictional advisory illustrates how VulnStack shows the installed version, the dependency path and the lowest fixed version.',
        severity: 'medium',
        references: [],
        affected: [],
        cwes: [],
      },
      remediation: { type: 'safe-patch', fixedVersion: '1.2.1' },
    },
  ],
  summary: {
    subprojects: 1,
    dependencies: 2,
    vulnerableDependencies: 1,
    findings: 1,
    bySeverity: { critical: 0, high: 0, medium: 1, low: 0, unknown: 0 },
  },
  warnings: [],
};
