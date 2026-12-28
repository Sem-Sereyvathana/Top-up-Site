// Read-only: inspect prisma_migrations state to diagnose the P3009 failed
// migration blocking deploys.
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();

async function main() {
  const rows = await p.$queryRawUnsafe<{ id: string; migration_name: string; finished_at: Date | null; applied_steps_count: number; logs: string | null; started_at: Date }>(
    `SELECT id, migration_name, finished_at, applied_steps_count, logs, started_at FROM "_prisma_migrations" ORDER BY started_at`
  );
  for (const r of rows) {
    console.log(`${r.migration_name}  finished=${r.finished_at ? r.finished_at.toISOString() : "NULL (FAILED/RUNNING)"}  steps=${r.applied_steps_count}`);
    if (r.logs) console.log(`   logs: ${r.logs.slice(0, 2000)}`);
  }
  const exists = await p.$queryRawUnsafe<{ exists: boolean }>(`SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'TelegramLoginToken')`);
  console.log("\nTelegramLoginToken table exists:", exists[0]?.exists);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => p.$disconnect());
