import { db } from "../src/server/db";
import { emit } from "../src/server/events";

interface Line {
  level: "info" | "warn" | "error" | "done";
  message?: string;
  costUsd?: number;
  stage?: { name: string; in: number; out: number; costUsd: number };
}

async function claim() {
  const next = await db.agentSkillRun.findFirst({
    where: { status: "queued", workspace: { breakers: { none: { tripped: true } } } },
    orderBy: { createdAt: "asc" },
  });
  if (!next) return null;
  const won = await db.agentSkillRun.updateMany({
    where: { id: next.id, status: "queued" },
    data: { status: "running", startedAt: new Date() },
  });
  return won.count ? next : null;
}

async function execute(run: NonNullable<Awaited<ReturnType<typeof claim>>>) {
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 30 * 60_000);
  const channel = `run:${run.id}`;
  let cost = Number(run.costUsd);
  const stages = [...(run.stages as object[])];
  let status: "succeeded" | "failed" | "cancelled" | "paused_budget" = "failed";
  let failure: string | null = "Runner ended without a done line";
  try {
    const response = await fetch(process.env.AGENT_RUNNER_URL!, {
      method: "POST",
      signal: abort.signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.AGENT_RUNNER_TOKEN}` },
      body: JSON.stringify({ runId: run.id, skill: run.skillSlug, input: run.input, maxCostUsd: Number(run.maxCostUsd) }),
    });
    if (!response.ok || !response.body) throw new Error(`Runner returned ${response.status}`);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    reading: for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const text of lines.filter(Boolean)) {
        const line = JSON.parse(text) as Line;
        cost += line.costUsd ?? 0;
        if (line.stage) stages.push(line.stage);
        const current = await db.agentSkillRun.update({ where: { id: run.id }, data: { costUsd: cost, stages } });
        if (line.message) await emit(run.workspaceId, channel, "log", { level: line.level, message: line.message.slice(0, 4000) });
        if (line.level === "done") {
          status = "succeeded";
          failure = null;
          break reading;
        }
        if (current.status === "cancelled") {
          status = "cancelled";
          failure = null;
          break reading;
        }
        if (cost >= Number(run.maxCostUsd) || (await overSpend(run.workspaceId))) {
          status = "paused_budget";
          failure = null;
          break reading;
        }
      }
    }
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  } finally {
    clearTimeout(timeout);
    abort.abort();
  }
  // A cancel issued while finishing wins over the worker's result.
  await db.agentSkillRun.updateMany({
    where: { id: run.id, status: "running" },
    data: { status, error: failure, finishedAt: new Date() },
  });
  await emit(run.workspaceId, channel, "status", { status });
  await emit(run.workspaceId, "activity", "run.finished", { runId: run.id, status });
}

async function overSpend(workspaceId: string): Promise<boolean> {
  const month = new Date();
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  const [workspace, spend] = await Promise.all([
    db.workspace.findUniqueOrThrow({ where: { id: workspaceId } }),
    db.agentSkillRun.aggregate({ where: { workspaceId, createdAt: { gte: month } }, _sum: { costUsd: true } }),
  ]);
  if (Number(spend._sum.costUsd ?? 0) < Number(workspace.spendLimitUsd)) return false;
  const tripped = { tripped: true, trippedAt: new Date() };
  await db.breaker.upsert({
    where: { workspaceId_metric: { workspaceId, metric: "monthly_spend" } },
    update: tripped,
    create: { workspaceId, metric: "monthly_spend", threshold: Number(workspace.spendLimitUsd), ...tripped },
  });
  await emit(workspaceId, "alerts", "breaker.tripped", { metric: "monthly_spend" });
  return true;
}

if (!process.env.AGENT_RUNNER_URL) {
  console.error("AGENT_RUNNER_URL is required to run the worker");
  process.exit(1);
}

let stopping = false;
process.on("SIGTERM", () => {
  stopping = true;
});
process.on("SIGINT", () => {
  stopping = true;
});

async function main() {
  while (!stopping) {
    const run = await claim();
    if (run) await execute(run);
    else await new Promise((r) => setTimeout(r, 2000));
  }
  await db.$disconnect();
}

void main();
