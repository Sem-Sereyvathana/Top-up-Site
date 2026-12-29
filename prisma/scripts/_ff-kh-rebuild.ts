// One-off: rebuild Free Fire (KH) around the cheaper KH channel codes.
//  * swap diamond packs from FREEFIRE_SGMY_* to FFKH_* where cheaper
//  * add the missing sizes (420 / 650 / 1100 / 2250)
//  * reprice to Kiraga-0.01 where profitable, with margin lock updated
//
// Dry run by default. --apply to write.
//   npx tsx --env-file=.env prisma/scripts/_ff-kh-rebuild.ts [--apply]
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// Kiraga FF-KH ladder (scraped 2026-12-29)
const KIRA: Record<string, number | null> = {
  "25": 0.24, "100": 0.88, "310": 2.67, "520": 4.47, "1060": 8.8,
  "1100": 7.45, "2180": 17.77, "5600": 43.98, "11500": 90.6,
  // KH-only sizes — no Kiraga match; priced to slot cleanly in our ladder
  "420": 4.46, "650": 5.37, "2250": 17.85,
  "205": 2.55, // slots between kira 100=$0.88 and 310=$2.67
  "20": 0.23, // undercuts kira 25=$0.24
};

// Bay2Game KH channel costs (live read 2026-12-29)
const KH_COST: Record<string, number> = {
  "20": 0.17, "100": 0.87, "205": 1.77, "420": 3.3, "650": 5.35,
  "1100": 8.79, "2250": 17.69,
};
// SGMY-lane costs (current, live read 2026-12-29) — for sizes the KH channel lacks
const SGMY_COST: Record<string, number> = {
  "25": 0.6, "100": 0.88, "310": 2.72, "520": 4.55, "1060": 8.89,
  "2180": 17.95, "5600": 44.69, "11500": 92.06,
};

async function main() {
  const game = await prisma.game.findUnique({ where: { slug: "free-fire-kh" }, select: { id: true, name: true } });
  if (!game) throw new Error("free-fire-kh not found");
  console.log(`Rebuilding ${game.name}`);

  const existing = await prisma.product.findMany({
    where: { gameId: game.id, active: true },
    select: { id: true, name: true, amount: true, priceUsd: true, costUsd: true, supplierOfferId: true, lockedMarginPct: true },
    orderBy: { priceUsd: "asc" },
  });

  // ── Part 1: swap / reprice existing diamond packs ──
  let updated = 0, repriced = 0, kept = 0, skipped = 0;
  for (const p of existing) {
    const size = String(p.amount > 0 ? p.amount : "");
    if (!/^\d+$/.test(size)) continue; // passes/bundles — untouched
    const kira = KIRA[size] ?? null;
    const khCost = KH_COST[size];
    const sgmyCost = SGMY_COST[size];
    const useKh = khCost !== undefined && (sgmyCost === undefined || khCost <= sgmyCost);
    const bestCost = useKh ? khCost : sgmyCost;
    if (bestCost === undefined) { console.log(`  SKIP (no cost known): ${p.name}`); skipped++; continue; }
    if (kira === null) { console.log(`  SKIP (no kira ref): ${p.name}`); skipped++; continue; }
    const target = r2(kira - 0.01);
    if (target <= bestCost) {
      console.log(`  KEEP (can't beat kira profitably): ${p.name} ours $${p.priceUsd} kira $${kira} cost $${bestCost}`);
      kept++;
      continue;
    }
    const margin = (target - bestCost) / target;
    const khCode = `FFKH_${size}DM`;
    const data: any = { costUsd: bestCost, lockedMarginPct: Math.max(0, Math.min(0.99, margin)) };
    if (useKh && p.supplierOfferId !== khCode) data.supplierOfferId = khCode;
    if (Math.abs(p.priceUsd - target) >= 0.005) data.priceUsd = target;
    if (APPLY && Object.keys(data).length) await prisma.product.update({ where: { id: p.id }, data });
    console.log(
      `  ${APPLY ? "UPD  " : "would"} ${p.name.padEnd(18)} offer=${String(p.supplierOfferId).padEnd(16)} -> ${useKh ? khCode : "(keep)"} | cost $${p.costUsd} -> $${bestCost} | price $${p.priceUsd} -> $${target} | margin ${(margin * 100).toFixed(1)}%`
    );
    updated++;
    if (data.priceUsd !== undefined) repriced++;
  }

  // ── Part 2: add KH-channel sizes we don't carry yet ──
  // NOTE: the KH lane sells a DIFFERENT ladder (20/205/420/650/1100/2250) than
  // SGMY (25/310/520/1060/2180/5600/11500) — only 100 overlaps. The new sizes
  // are ADDITIONS, not replacements; the SGMY packs stay.
  const haveSizes = new Set(existing.map((p) => String(p.amount)));
  for (const size of ["20", "205", "420", "650", "2250"]) {
    if (haveSizes.has(size)) continue;
    const cost = KH_COST[size];
    const kira = KIRA[size];
    if (cost === undefined || kira === null || kira === undefined) continue;
    const target = r2(kira - 0.01);
    if (target <= cost) {
      console.log(`  SKIP-NEW (no profit): ${size} target $${target} cost $${cost}`);
      continue;
    }
    const margin = (target - cost) / target;
    const data = {
      gameId: game.id, active: true, bonus: 0, sortOrder: 0,
      name: `${size} Diamonds`,
      amount: Number(size),
      priceUsd: target,
      costUsd: cost,
      supplierOfferId: `FFKH_${size}DM`,
      lockedMarginPct: Math.max(0, Math.min(0.99, margin)),
    };
    if (APPLY) await prisma.product.create({ data });
    console.log(`  ${APPLY ? "ADD  " : "would add"} ${size} Diamonds  offer=FFKH_${size}DM cost $${cost} price $${target} margin ${(margin * 100).toFixed(1)}%`);
  }
  console.log(`\n${APPLY ? "APPLIED" : "DRY RUN"}: ${updated} updated (${repriced} repriced), ${kept} kept, ${skipped} skipped.`);
  if (!APPLY) console.log("(dry run — pass --apply)");
}
main().then(() => prisma.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
