import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
async function main() {
  const games = await p.game.findMany({
    select: { name: true, active: true, featured: true, products: { select: { active: true, lockedMarginPct: true, costUsd: true } } },
    orderBy: { name: "asc" },
  });
  let locked = 0, cost = 0, act = 0;
  for (const g of games) {
    if (!g.active) continue;
    const a = g.products.filter((x) => x.active);
    act += a.length;
    cost += a.filter((x) => x.costUsd !== null).length;
    locked += a.filter((x) => x.lockedMarginPct !== null).length;
  }
  console.log(`active products ${act} | with cost ${cost} | margin locked ${locked}`);
  console.log("unlocked active products with cost (candidates):");
  for (const g of games) {
    if (!g.active) continue;
    for (const pr of g.products) {
      if (pr.active && pr.lockedMarginPct === null && pr.costUsd !== null) console.log(`  ${g.name} (${pr.lockedMarginPct === null ? "no lock" : "?"})`);
    }
  }
}
main().finally(() => p.$disconnect());
