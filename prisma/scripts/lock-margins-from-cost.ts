// One-off: initialize lockedMarginPct from the stored costUsd snapshot so the
// FazerCards watcher (lib/fazerWatch.ts) preserves the CURRENT profit per pack
// when the supplier comes back, instead of locking whatever margin exists at
// reconnect time.
//
// Rule (agreed with the operator):
//   * only active products that already have a costUsd record
//   * ONLY exclusion by game: EA FC Mobile (KH)
//   * zero / negative-profit products are LEFT UNLOCKED and reported —
//     locking them would freeze a 0% margin forever
//
// No prices are changed. lockedMarginPct = (price - cost) / price, capped to
// (0, 0.99) exactly like the watcher's own initialization.
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

const EXCLUDED_GAME_SLUGS = new Set(["eafc-mobile-kh"]);

async function main() {
  const games = await p.game.findMany({
    select: { id: true, name: true, slug: true, products: { select: { id: true, name: true, priceUsd: true, costUsd: true, lockedMarginPct: true, active: true } } },
  });

  let locked = 0, skippedNoCost = 0, skippedExcluded = 0, skippedBadMargin = 0;
  const zeroProfit: { game: string; name: string; price: number; cost: number }[] = [];

  for (const g of games) {
    for (const prod of g.products) {
      if (!prod.active) continue;
      if (EXCLUDED_GAME_SLUGS.has(g.slug)) { skippedExcluded++; continue; }
      if (prod.lockedMarginPct !== null) continue; // already locked — never rewrite
      if (prod.costUsd === null || prod.costUsd <= 0) { skippedNoCost++; continue; }
      const margin = (prod.priceUsd - prod.costUsd) / Math.max(prod.priceUsd, 0.01);
      if (prod.priceUsd - prod.costUsd <= 0) {
        zeroProfit.push({ game: g.name, name: prod.name, price: prod.priceUsd, cost: prod.costUsd });
        skippedBadMargin++;
        continue;
      }
      const clamped = Math.max(0.000001, Math.min(0.99, margin));
      await p.product.update({ where: { id: prod.id }, data: { lockedMarginPct: r6(clamped) } });
      locked++;
    }
  }

  console.log(`lockedMarginPct set on ${locked} products`);
  console.log(`skipped: no cost record ${skippedNoCost}, EA FC Mobile ${skippedExcluded}, zero/negative-profit ${skippedBadMargin}`);
  if (zeroProfit.length) {
    console.log("\nZERO / NEGATIVE PROFIT (left unlocked):");
    for (const z of zeroProfit) console.log(`  ${z.game} — ${z.name}: price $${z.price.toFixed(2)} vs cost $${z.cost.toFixed(2)} (profit $${(z.price - z.cost).toFixed(4)})`);
  }
}
main().finally(() => p.$disconnect());
