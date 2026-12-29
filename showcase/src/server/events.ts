import type { Prisma } from "@prisma/client";
import { db } from "./db";

/** Per-workspace advisory lock keeps event IDs in commit order, so SSE cursors never skip rows. */
export async function emit(workspaceId: string, channel: string, type: string, payload: Prisma.InputJsonValue) {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${workspaceId}))`;
    await tx.event.create({ data: { workspaceId, channel, type, payload } });
  });
}
