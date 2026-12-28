// Approved by operator 2026-12-28.
//
// Restores pre-wipe per-product cost records from the Dec 19 rebuild snapshot
// (prisma/scripts/restore-products.json — extracted from commit 0ffc2d2), then
// re-locks each product's margin from that cost, so the FazerCards watcher
// preserves the margins the operator set BEFORE the Dec 18 DB wipe.
//
// Rules:
//   - match products by (game slug + supplierOfferId), fallback (game + name)
//   - only write costUsd when the backup has a real value (> 0)
//   - active products: recompute lockedMarginPct = (price - cost) / price
//       * only when it is currently NULL (never rewrite an existing lock)
//       * skip + report zero/negative-profit rows (locking those would
//         freeze a 0% margin forever)
//   - never touches prices, orders, users, or settings
//
// Dry run by default; pass --apply to write.
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

interface BackupRow {
  game: string;
  name: string;
  supplierOfferId: string | null;
  costUsd: number | null;
  priceUsd: number;
}

function loadBackup(): Record<string, BackupRow[]> {
  const file = path.join(process.cwd(), "tmp-scripts", "restore-products.json");
  return JSON.parse(readFileSync(file, "utf8"));
}

async function main() {
  const backup = loadBackup();
  let matched = 0, costUpdated = 0, lockedNow = 0, stillNoCost = 0;
  const zeroProfit: string[] = [];
  const noMatch: string[] = [];

  for (const [gameSlug, rows] of Object.entries(backup)) {
    const game = await prisma.game.findUnique({ where: { slug: gameSlug }, select: { id: true } });
    if (!game) { noMatch.push(`${gameSlug}: game gone`); continue; }

    const current = await prisma.product.findMany({
      where: { gameId: game.id },
      select: { id: true, name: true, priceUsd: true, costUsd: true, lockedMarginPct: true, active: true, supplierOfferId: true },
    });
    const byOffer = new Map(current.filter((p) => p.supplierOfferId).map((p) => [p.supplierOfferId as string, p]));
    const byName = new Map(current.map((p) => [p.name.trim().toLowerCase(), p]));

    for (const row of rows) {
      if (row.costUsd === null || row.costUsd <= 0) continue;
      const target =
        (row.supplierOfferId ? byOffer.get(row.supplierOfferId) : undefined) ??
        byName.get(row.name.trim().toLowerCase());
      if (!target) { noMatch.push(`${gameSlug} — ${row.name}`); continue; }

      matched++;
      const data: { costUsd?: number; lockedMarginPct?: number } = {};
      if (Math.abs((target.costUsd ?? -1) - row.costUsd) > 1e-9) data.costUsd = row.costUsd;

      const profit = target.priceUsd - row.costUsd;
      if (target.active) {
        if (profit <= 0) {
          zeroProfit.push(`${gameSlug} — ${target.name}: price $${target.priceUsd.toFixed(2)} cost $${row.costUsd.toFixed(2)}`);
        } else if (target.lockedMarginPct === null) {
          data.lockedMarginPct = r6(Math.max(1e-6, Math.min(0.99, profit / Math.max(target.priceUsd, 0.01))));
        }
      }
      if (Object.keys(data).length === 0) continue;
      if (APPLY) await prisma.product.update({ where: { id: target.id }, data });
      if (data.costUsd !== undefined) costUpdated++;
      if (data.lockedMarginPct !== undefined) lockedNow++;
    }
  }

  const total = await prisma.product.count({ where: { active: true } });
  const withCost = await prisma.product.count({ where: { active: true, costUsd: { not: null } } });
  const locked = await prisma.product.count({ where: { active: true, lockedMarginPct: { not: null } } });

  console.log(`${APPLY ? "APPLY" : "DRY"}: matched ${matched}, cost updates ${costUpdated}, new margin locks ${lockedNow}`);
  console.log(`ACTIVE PRODUCTS NOW: ${total}, withCost: ${withCost}, locked: ${locked}`);
  if (zeroProfit.length) {
    console.log(`\nZERO/NEGATIVE PROFIT (left unlocked) (${zeroProfit.length}):`);
    for (const z of zeroProfit) console.log("  " + z);
  }
  if (noMatch.length) {
    console.log(`\nNO MATCH (${noMatch.length}):`);
    for (const n of noMatch.slice(0, 20)) console.log("  " + n);
    if (noMatch.length > 20) console.log(`  … and ${noMatch.length - 20} more`);
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
