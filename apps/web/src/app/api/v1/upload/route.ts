import { findOrCreateProject, saveScan, verifyApiToken } from '@/server/store';
import { ECOSYSTEMS, safeHttpUrl, type Ecosystem } from '@vulnstack/core';
import { z } from 'zod';
import {
  config,
  enforceRateLimit,
  handle,
  HttpError,
  json,
  originOf,
  parse,
  readJson,
} from '@/server/api';
import { getDb } from '@/server/db';

export const runtime = 'nodejs';
// Vercel function limit (ignored by the Docker/standalone server). Keep VULNSTACK_SCAN_TIMEOUT_MS below it.
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const severity = z.enum(['critical', 'high', 'medium', 'low', 'unknown']);
const counts = z.looseObject({
  critical: z.number(),
  high: z.number(),
  medium: z.number(),
  low: z.number(),
  unknown: z.number(),
});

// Upper bounds keep one request from bloating the database or overflowing a column.
const MAX_FINDINGS = 20_000;
const MAX_SUBPROJECTS = 1_000;
const MAX_DEPENDENCIES = 50_000;
const MAX_CHAIN = 200;
const INT32_MAX = 2_147_483_647;
const short = (max: number) => z.string().max(max);

// References are rendered as links to every tenant that sees the advisory, so only
// absolute http(s) URLs are kept; anything else (javascript:, data:, ...) is dropped.
const references = z
  .array(z.looseObject({ url: z.string() }))
  .max(500)
  .transform((refs) =>
    refs.flatMap((ref) => {
      const url = safeHttpUrl(ref.url);
      return url ? [{ ...ref, url }] : [];
    }),
  );

// Minimal shape check: enough for saveScan to be safe, tolerant of additive CLI fields.
const findingSchema = z.looseObject({
  fingerprint: z.string().min(1).max(500),
  subproject: short(1000),
  dependency: z.looseObject({
    ecosystem: z.enum(ECOSYSTEMS as unknown as [Ecosystem, ...Ecosystem[]]),
    name: short(500),
    version: short(500),
    isDirect: z.boolean(),
    sourceFile: short(1000),
    confidence: z.enum(['high', 'medium', 'low']),
  }),
  chain: z.array(short(500)).max(MAX_CHAIN),
  pathCount: z.number().int().min(0).max(INT32_MAX),
  vulnerability: z.looseObject({
    id: z.string().min(1).max(200),
    aliases: z.array(short(200)).max(200),
    summary: short(5000),
    details: short(100_000).optional(),
    severity,
    references,
    cwes: z.array(short(100)).max(200),
  }),
  remediation: z.looseObject({
    type: z.enum(['safe-patch', 'breaking-update', 'no-fix']),
    fixedVersion: short(500).optional(),
  }),
});

const bodySchema = z.object({
  project: z.string().trim().min(1).max(100),
  report: z.looseObject({
    schemaVersion: z.literal(1),
    tool: z.looseObject({ name: z.string(), version: z.string() }),
    startedAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'must be a date'),
    // Stored in a 32-bit integer column after rounding.
    durationMs: z.number().min(0).max(INT32_MAX),
    findings: z.array(findingSchema).max(MAX_FINDINGS),
    summary: z.looseObject({
      subprojects: z.number(),
      dependencies: z.number(),
      vulnerableDependencies: z.number(),
      findings: z.number(),
      bySeverity: counts,
    }),
    subprojects: z
      .array(
        z.looseObject({
          path: short(1000),
          dependencies: z
            .array(
              z.looseObject({
                ecosystem: z.enum(ECOSYSTEMS as unknown as [Ecosystem, ...Ecosystem[]]),
                name: short(500),
                version: short(500),
              }),
            )
            .max(MAX_DEPENDENCIES),
        }),
      )
      .max(MAX_SUBPROJECTS),
    warnings: z.array(z.looseObject({ message: z.string() })).max(1_000),
  }),
});

function bearer(request: Request): string | undefined {
  return /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
}

export function POST(request: Request) {
  return handle(async () => {
    const token = bearer(request);
    const db = await getDb();
    const userId = token ? await verifyApiToken(db, token) : null;
    if (!userId) throw new HttpError('Invalid or missing API token', 401);
    enforceRateLimit(userId);

    const body = parse(bodySchema, await readJson(request, config.maxUploadBytes));
    const project = await findOrCreateProject(db, userId, body.project, 'cli');
    // The loose schema keeps unknown fields; the shape saveScan reads is validated above.
    const scan = await saveScan(
      db,
      project.id,
      body.report as unknown as Parameters<typeof saveScan>[2],
      'cli',
    );
    const url = `${originOf(request)}/projects/${project.id}/scans/${scan.id}`;
    return json({ projectId: project.id, scanId: scan.id, url }, 201);
  });
}
