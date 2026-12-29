import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/server/password";

const db = new PrismaClient();

async function main() {
  const { OWNER_EMAIL, OWNER_PASSWORD, WORKSPACE_NAME } = process.env;
  if (!OWNER_EMAIL || !WORKSPACE_NAME || !OWNER_PASSWORD || OWNER_PASSWORD.length < 12) {
    throw new Error("Set OWNER_EMAIL, WORKSPACE_NAME and OWNER_PASSWORD (12+ characters)");
  }
  if (await db.membership.count({ where: { role: "owner" } })) throw new Error("An owner already exists");
  const passwordHash = await hashPassword(OWNER_PASSWORD);
  await db.workspace.create({
    data: {
      name: WORKSPACE_NAME,
      memberships: {
        create: { role: "owner", user: { create: { email: OWNER_EMAIL.toLowerCase(), name: "Owner", passwordHash } } },
      },
    },
  });
}

main()
  .then(() => db.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await db.$disconnect();
    process.exit(1);
  });
