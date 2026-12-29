import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError, route } from "@/server/api";
import { db } from "@/server/db";
import { writeExport, type Row } from "@/server/exporter";
import { storagePath } from "@/server/storage";

export const dynamic = "force-dynamic";

const COLUMNS = {
  signals: ["account", "type", "tier", "signalDate", "sourceUrl", "icpReason"],
  runs: ["skillSlug", "status", "costUsd", "createdAt", "finishedAt"],
} as const;

const Create = z.object({
  dataset: z.enum(["signals", "runs"]),
  format: z.enum(["csv", "parquet", "duckdb"]),
  columns: z.array(z.string()).min(1),
});

export const GET = route({ permission: "data:export" }, ({ actor }) =>
  db.exportJob.findMany({ where: { workspaceId: actor.workspaceId }, orderBy: { createdAt: "desc" }, take: 50 }),
);

export const POST = route({ permission: "data:export", body: Create, audit: "export.create", perMinute: 6 }, async ({ actor, body }) => {
  const allowed: readonly string[] = COLUMNS[body.dataset];
  const columns = body.columns.filter((c) => allowed.includes(c));
  if (!columns.length) throw new ApiError(422, "VALIDATION_FAILED", "No valid columns");
  const args = { where: { workspaceId: actor.workspaceId }, take: 50_001 };
  const records: Record<string, unknown>[] =
    body.dataset === "signals" ? await db.signal.findMany(args) : await db.agentSkillRun.findMany(args);
  if (records.length > 50_000) throw new ApiError(413, "EXPORT_LIMIT_EXCEEDED", "Export is limited to 50,000 rows");
  if (!records.length) throw new ApiError(422, "NO_ROWS", "Nothing to export");
  const rows: Row[] = records.map((r) =>
    Object.fromEntries(columns.map((c) => {
      const v = r[c];
      const value = v === null || v === undefined ? null
        : v instanceof Date ? v.toISOString()
        : typeof v === "number" || typeof v === "string" ? v
        : Number(v);
      return [c, value];
    })),
  );
  const storageKey = `exports/${actor.workspaceId}/${randomUUID()}.${body.format}`;
  await writeExport(rows, columns, body.format, storagePath(storageKey));
  return db.exportJob.create({
    data: {
      workspaceId: actor.workspaceId, createdById: actor.userId, dataset: body.dataset, format: body.format,
      rows: rows.length, storageKey, expiresAt: new Date(Date.now() + 86_400_000),
    },
  });
});
