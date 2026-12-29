import { PrismaClient, type Role } from "@prisma/client";
import { hashPassword } from "../src/server/password";

const db = new PrismaClient();
const ROLES: Role[] = ["owner", "admin", "builder", "analyst", "viewer"];

async function main() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12) throw new Error("Set SEED_PASSWORD (12+ characters)");
  if (process.env.NODE_ENV === "production") throw new Error("Seeding is disabled in production");
  const workspace = await db.workspace.upsert({
    where: { id: "seed-workspace" },
    update: {},
    create: { id: "seed-workspace", name: "Demo Workspace" },
  });
  for (const role of ROLES) {
    const email = `${role}@example.test`;
    const user = await db.user.upsert({
      where: { email },
      update: { passwordHash: await hashPassword(password) },
      create: { email, name: role, passwordHash: await hashPassword(password) },
    });
    await db.membership.upsert({
      where: { userId_workspaceId: { userId: user.id, workspaceId: workspace.id } },
      update: { role },
      create: { userId: user.id, workspaceId: workspace.id, role },
    });
  }
  await db.breaker.upsert({
    where: { workspaceId_metric: { workspaceId: workspace.id, metric: "bounce_rate" } },
    update: {},
    create: { workspaceId: workspace.id, metric: "bounce_rate", threshold: 0.03 },
  });
}

main().finally(() => db.$disconnect());
