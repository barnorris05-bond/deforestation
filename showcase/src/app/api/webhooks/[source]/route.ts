import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, errorResponse } from "@/server/api";
import { sha256, webhookSecret } from "@/server/crypto";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { hit } from "@/server/rateLimit";
import { ingestSignal, SignalInput } from "@/server/signals";

export const dynamic = "force-dynamic";

const Build = z.object({ commit: z.string().max(64), step: z.string().max(100), percent: z.number().min(0).max(100) });
const Budget = z.object({
  commit: z.string().max(64),
  routes: z
    .array(
      z.object({
        route: z.string().max(200),
        firstLoadKb: z.number().nonnegative(),
        mediaMb: z.number().nonnegative(),
        lcpMs: z.number().int().nonnegative(),
        cls: z.number().nonnegative(),
      }),
    )
    .max(200),
});

export async function POST(req: NextRequest, { params }: { params: { source: string } }) {
  const requestId = randomUUID();
  try {
    const workspaceId = req.headers.get("x-bp-workspace") ?? "";
    const timestamp = req.headers.get("x-bp-timestamp") ?? "";
    const signature = req.headers.get("x-bp-signature") ?? "";
    if (!(await hit(`hook:${workspaceId.slice(0, 64)}`, 300, 60))) throw new ApiError(429, "RATE_LIMITED", "Too many deliveries");
    if (Number(req.headers.get("content-length") ?? 0) > 1_000_000) throw new ApiError(413, "TOO_LARGE", "Body too large");
    const raw = await req.text();
    const expected = createHmac("sha256", webhookSecret(workspaceId)).update(`${timestamp}.${params.source}.${raw}`).digest();
    const received = Buffer.from(signature, "hex");
    const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) < 300;
    if (!fresh || expected.length !== received.length || !timingSafeEqual(expected, received)) {
      throw new ApiError(401, "BAD_SIGNATURE", "Signature check failed");
    }
    const json: unknown = JSON.parse(raw);
    const deliveryId = sha256(`${workspaceId}.${params.source}.${raw}`);
    if (await db.webhookDelivery.findUnique({ where: { id: deliveryId } })) {
      return NextResponse.json({ ok: true, data: { duplicate: true } });
    }
    if (params.source === "signals") await ingestSignal(workspaceId, SignalInput.parse(json));
    else if (params.source === "build") await emit(workspaceId, "activity", "build.progress", Build.parse(json));
    else if (params.source === "budget") {
      const { commit, routes } = Budget.parse(json);
      await db.budgetReport.createMany({ data: routes.map((r) => ({ ...r, commit, workspaceId })) });
    } else throw new ApiError(404, "NOT_FOUND", "Unknown source");
    // Recorded after success so a failed delivery can be retried.
    await db.webhookDelivery.create({ data: { id: deliveryId, workspaceId, source: params.source } });
    return NextResponse.json({ ok: true, data: null });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
