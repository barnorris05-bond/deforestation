import { z } from "zod";
import { route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Query = z.object({
  channel: z.string().regex(/^(activity|alerts|run:[a-z0-9]+)$/),
  after: z.string().regex(/^\d+$/).optional(),
});

export const GET = route({ permission: "app:read", query: Query, perMinute: 60 }, async ({ actor, query, req }) => {
  const resume = req.headers.get("last-event-id") ?? query.after;
  const where = { workspaceId: actor.workspaceId, channel: query.channel };
  let cursor: bigint;
  if (resume && /^\d+$/.test(resume)) cursor = BigInt(resume);
  else if (query.channel.startsWith("run:")) cursor = 0n;
  else cursor = (await db.event.findFirst({ where, orderBy: { id: "desc" } }))?.id ?? 0n;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Connections close after 5 minutes so membership is re-checked on reconnect.
      const deadline = Date.now() + 5 * 60_000;
      let beat = Date.now();
      controller.enqueue(encoder.encode("retry: 2000\n\n"));
      try {
        while (!req.signal.aborted && Date.now() < deadline) {
          const rows = await db.event.findMany({ where: { ...where, id: { gt: cursor } }, orderBy: { id: "asc" }, take: 200 });
          for (const row of rows) {
            cursor = row.id;
            const data = JSON.stringify({ type: row.type, payload: row.payload, ts: row.createdAt });
            controller.enqueue(encoder.encode(`id: ${row.id}\ndata: ${data}\n\n`));
          }
          if (Date.now() - beat > 15_000) {
            controller.enqueue(encoder.encode(": ping\n\n"));
            beat = Date.now();
          }
          await new Promise((r) => setTimeout(r, 1000));
        }
        controller.close();
      } catch (error) {
        if (!req.signal.aborted) controller.error(error);
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" },
  });
});
