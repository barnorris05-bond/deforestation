import { ApiError, route } from "@/server/api";
import { decrypt } from "@/server/crypto";
import { db } from "@/server/db";
import { PROVIDERS } from "@/server/providers";

export const dynamic = "force-dynamic";

export const POST = route({ permission: "integration:manage", perMinute: 10 }, async ({ actor, params }) => {
  const connection = await db.mcpConnection.findFirst({ where: { id: params.id, workspaceId: actor.workspaceId } });
  if (!connection) throw new ApiError(404, "NOT_FOUND", "Connection not found");
  const spec = PROVIDERS[connection.provider as keyof typeof PROVIDERS];
  const { url, headers } = spec.probe(decrypt(connection.secretCipher));
  const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(8000) }).catch(() => null);
  const status = response?.ok ? "connected" : "failed";
  await db.mcpConnection.update({ where: { id: connection.id }, data: { status, testedAt: new Date() } });
  if (status === "failed") throw new ApiError(502, "CONNECTION_TEST_FAILED", "Provider rejected the test request");
  return { status };
});
