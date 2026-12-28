import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();

async function main() {
  const games = await p.game.findMany({
    select: {
      name: true, slug: true, active: true,
      products: { select: { name: true, priceUsd: true, costUsd: true, lockedMarginPct: true, active: true } },
    },
    orderBy: { name: "asc" },
  });
  let lockedTotal = 0, costTotal = 0, prodTotal = 0;
  for (const g of games) {
    const prods = g.products;
    const active = prods.filter((x) => x.active);
    const locked = active.filter((x) => x.lockedMarginPct !== null);
    const hasCost = active.filter((x) => x.costUsd !== null);
    const noProfit = active.filter((x) => x.costUsd !== null && x.priceUsd - x.costUsd <= 0);
    lockedTotal += locked.length; costTotal += hasCost.length; prodTotal += active.length;
    console.log(
      `${g.name.padEnd(28)} active:${String(active.length).padStart(3)}  lockedMargin:${String(locked.length).padStart(3)}  hasCost:${String(hasCost.length).padStart(3)}` +
      (noProfit.length ? `  ZERO/NEG-PROFIT:${noProfit.length}` : "")
    );
    for (const x of noProfit) console.log(`    WARN ${x.name} price $${x.priceUsd} cost $${x.costUsd}`);
  }
  console.log(`\nTOTAL active products: ${prodTotal}, with lockedMarginPct: ${lockedTotal}, with costUsd: ${costTotal}`);
}
main().finally(() => p.$disconnect());
