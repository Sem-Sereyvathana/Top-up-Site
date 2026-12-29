// One-off: switch MLBB-KH diamond packs from MLBBGLOBAL-* (KH category) to
// regionless MLBB_* codes (cheaper lane), reprice to Kiraga-0.01 with the
// margin lock updated so the watcher preserves the undercut.
//
// Dry run by default. --apply to write.
//   npx tsx --env-file=.env prisma/scripts/_mlbb-regionless-swap.ts [--apply]
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// Kiraga's MLBB-KH ladder (scraped 2026-12-29, tmp-research/kiraga-prices-2026-12-29.json)
const KIRA: Record<string, number> = {
  55: 0.85, 86: 1.29, 165: 2.45, 172: 2.55, 257: 3.89, 343: 5.3, 429: 6.39,
  514: 7.7, 600: 8.95, 706: 10.3, 878: 12.99, 963: 13.98, 1220: 18.49,
  1412: 20.5, 2195: 32, 2901: 42, 3688: 51.49, 4394: 63, 5532: 75.99,
  6238: 87, 7727: 115, 9288: 130, 11483: 161,
};

// Regionless MLBB_* codes (live Bay2Game read 2026-12-29)
const COST: Record<string, number> = {
  55: 0.8, 86: 1.25, 165: 2.38, 172: 2.48, 257: 3.63, 343: 4.89, 429: 6.12,
  514: 7.27, 600: 8.52, 706: 9.8, 878: 12.28, 963: 13.44, 1220: 17.26,
  1412: 19.6, 2195: 29.62, 2901: 39.43, 3688: 49.42, 4394: 59.22, 5532: 74.56,
  6238: 84.36, 7727: 104.18, 9288: 123.89, 11483: 153.51,
};

async function main() {
  const game = await prisma.game.findUnique({ where: { slug: "mobile-legends-kh" }, select: { id: true, name: true } });
  if (!game) throw new Error("mobile-legends-kh game not found");

  const products = await prisma.product.findMany({
    where: { gameId: game.id, active: true, supplierOfferId: { startsWith: "MLBBGLOBAL-" } },
    select: { id: true, name: true, amount: true, bonus: true, priceUsd: true, costUsd: true, supplierOfferId: true },
  });
  console.log(`MLBBGLOBAL packs on ${game.name}: ${products.length}`);

  let swapped = 0, repriced = 0, unmapped = 0;
  for (const p of products) {
    // units = amount+bonus, e.g. "86 Diamonds (78 + 8 Bonus)" amount=86 bonus=0? verify per row
    const units = p.amount + p.bonus;
    const sizeKey = String(units);
    const newCode = `MLBB_${sizeKey}`;
    if (!(sizeKey in COST) || !(sizeKey in KIRA)) {
      console.log(`  SKIP (no regionless/kiraga mapping): ${p.name} offer=${p.supplierOfferId}`);
      unmapped++;
      continue;
    }
    const cost = COST[sizeKey];
    const target = r2(KIRA[sizeKey] - 0.01);
    if (target <= cost) {
      console.log(`  SKIP (no profit): ${p.name} target=$${target} cost=$${cost}`);
      unmapped++;
      continue;
    }
    const margin = (target - cost) / target;
    const data: any = {
      supplierOfferId: newCode,
      costUsd: cost,
      lockedMarginPct: Math.max(0, Math.min(0.99, margin)),
    };
    if (Math.abs(p.priceUsd - target) >= 0.005) data.priceUsd = target;
    if (APPLY) {
      await prisma.product.update({ where: { id: p.id }, data });
    }
    const changedPrice = data.priceUsd !== undefined;
    console.log(`  ${APPLY ? "SWAP" : "would swap"} ${p.name.padEnd(34)} offer ${p.supplierOfferId} -> ${newCode} | cost $${p.costUsd} -> $${cost}${changedPrice ? ` | price $${p.priceUsd} -> $${target}` : " | price unchanged"} | margin ${(margin * 100).toFixed(1)}%`);
    swapped++;
    if (changedPrice) repriced++;
  }
  console.log(`\n${APPLY ? "APPLIED" : "DRY RUN"}: ${swapped} swapped, ${repriced} repriced, ${unmapped} skipped.`);
  if (!APPLY) console.log("(dry run — pass --apply)");
}
main().then(() => prisma.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
