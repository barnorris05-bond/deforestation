// Dev-only local PostgreSQL for Prisma migrations, seed and tests.
// Uses a persistent data directory at showcase/.pgdata (gitignored).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const databaseDir = path.join(root, ".pgdata");
const port = Number(process.env.DEV_DB_PORT ?? 5432);
const user = process.env.DEV_DB_USER ?? "postgres";
const password = process.env.DEV_DB_PASSWORD ?? "postgres";
const database = process.env.DEV_DB_NAME ?? "blueprint";

const pg = new EmbeddedPostgres({
  databaseDir,
  port,
  user,
  password,
  persistent: true,
  autoRehydrateSymlinks: true,
  onLog: (message) => {
    if (/ready to accept connections|listening on/i.test(message)) console.log(`[dev-db] ${message}`);
  },
  onError: (err) => console.error("[dev-db]", err instanceof Error ? err.message : err),
});

async function main() {
  if (!fs.existsSync(path.join(databaseDir, "PG_VERSION"))) {
    console.log("[dev-db] initialising data directory");
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase(database);
    console.log(`[dev-db] created database ${database}`);
  } catch (err) {
    const code = typeof err === "object" && err !== null && "code" in err ? String(err.code) : "";
    if (code !== "42P04") throw err;
  }
  console.log(`[dev-db] READY postgresql://${user}:***@127.0.0.1:${port}/${database}`);

  const shutdown = async () => {
    try {
      await pg.stop();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  setInterval(() => {}, 1 << 30);
}

main().catch((err) => {
  console.error("[dev-db] failed:", err);
  process.exit(1);
});
