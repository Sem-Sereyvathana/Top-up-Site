import { PrismaClient } from "@prisma/client";

const p = new PrismaClient() as any;

async function main() {
  const models = Object.keys(p).filter((k) => !k.startsWith("_") && !k.startsWith("$"));
  console.log("MODELS:", models.join(", "));
  const out: Record<string, number> = {};
  for (const m of models) {
    if (typeof p[m]?.count === "function") {
      try {
        out[m] = await p[m].count();
      } catch {
        /* table may not exist */
      }
    }
  }
  console.log(JSON.stringify(out, null, 1));
}

main().finally(() => p.$disconnect());
