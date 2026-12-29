import { z } from "zod";
import { db } from "./db";
import { emit } from "./events";

export const SignalInput = z.object({
  account: z.string().trim().toLowerCase().min(3).max(253),
  type: z.string().min(1).max(64),
  signalDate: z.coerce.date(),
  sourceUrl: z.string().url().max(2000).refine((u) => u.startsWith("https://") || u.startsWith("http://")),
  icpReason: z.string().max(500),
  firstParty: z.boolean().default(false),
  highFit: z.boolean().default(false),
});

export function computeTier(firstParty: boolean, datedSignals90d: number, highFit: boolean): 1 | 2 | 3 {
  if (firstParty || datedSignals90d >= 2) return 1;
  return datedSignals90d === 1 || highFit ? 2 : 3;
}

export async function ingestSignal(workspaceId: string, input: z.infer<typeof SignalInput>) {
  const { highFit, ...data } = input;
  const since = new Date(Date.now() - 90 * 86_400_000);
  const prior = await db.signal.count({
    where: { workspaceId, account: data.account, dismissedAt: null, signalDate: { gte: since } },
  });
  const dated = prior + (data.signalDate >= since ? 1 : 0);
  const tier = computeTier(data.firstParty, dated, highFit);
  const signal = await db.signal.create({ data: { ...data, tier, workspaceId } });
  if (tier === 1) {
    await db.alert.create({
      data: { workspaceId, title: `Tier 1 signal: ${data.account}`, severity: "critical", slaDueAt: new Date(Date.now() + 5 * 60_000) },
    });
    await emit(workspaceId, "alerts", "signal.tier1", { signalId: signal.id, account: data.account });
  }
  return signal;
}
