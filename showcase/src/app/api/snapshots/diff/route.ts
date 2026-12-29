import { z } from "zod";
import { ApiError, route } from "@/server/api";
import { db } from "@/server/db";
import { diffSnapshots, type SnapshotItem } from "@/server/diff";

export const dynamic = "force-dynamic";

const Query = z.object({ base: z.string().max(64), head: z.string().max(64) });

export const GET = route({ permission: "app:read", query: Query }, async ({ actor, query }) => {
  const find = (id: string) => db.snapshot.findFirst({ where: { id, workspaceId: actor.workspaceId } });
  const [base, head] = await Promise.all([find(query.base), find(query.head)]);
  if (!base || !head) throw new ApiError(404, "NOT_FOUND", "Snapshot not found");
  if (base.source !== head.source) throw new ApiError(422, "SOURCE_MISMATCH", "Snapshots must share a source");
  return diffSnapshots(base.items as unknown as SnapshotItem[], head.items as unknown as SnapshotItem[]);
});
