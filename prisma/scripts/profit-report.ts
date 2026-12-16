import { PrismaClient } from "@prisma/client";
import { readOffers, partsFor, isFazerConfigured } from "../../lib/fazercards";
const prisma = new PrismaClient();
const r2 = (n: number) => Math.round(n * 100) / 100;

async function report(slug: string) {
  const g = await prisma.game.findUnique({ where: { slug }, select: { id: true, name: true, supplierSlug: true } });
  if (!g?.supplierSlug) { console.log(`\n${slug}: no supplier`); return; }
  const offers = await readOffers(g.supplierSlug, "topup");
  const prods = await prisma.product.findMany({
    where: { gameId: g.id, active: true },
    select: { name: true, priceUsd: true, supplierOfferId: true },
    orderBy: { priceUsd: "asc" },
  });

  const rows: { name: string; price: number; cost: number; profit: number; pct: number }[] = [];
  let totalProfit = 0, totalRev = 0, totalCost = 0, noCost = 0;
  for (const p of prods) {
    if (!p.supplierOfferId) { noCost++; continue; }
    let cost = 0, ok = true;
    for (const part of partsFor(g.supplierSlug, p.supplierOfferId)) {
      if (part.kind !== "topup") continue;
      const o = offers.get(part.offerId);
      if (!o) { ok = false; break; }
      cost += o.cost;
    }
    if (!ok) { noCost++; continue; }
    const profit = r2(p.priceUsd - cost);
    const pct = cost > 0 ? (profit / cost) * 100 : 0;
    rows.push({ name: p.name, price: p.priceUsd, cost: r2(cost), profit, pct });
    totalProfit += profit; totalRev += p.priceUsd; totalCost += cost;
  }

  console.log(`\n=== ${g.name} — ${rows.length} packages ===`);
  console.log(`${"Package".padEnd(26)} ${"Price".padStart(8)} ${"Cost".padStart(8)} ${"Profit".padStart(8)} ${"Margin".padStart(8)}`);
  for (const r of rows) {
    const flag = r.profit <= 0 ? " ❌" : "";
    console.log(`${r.name.padEnd(26)} $${r.price.toFixed(2).padStart(7)} $${r.cost.toFixed(2).padStart(7)} $${r.profit.toFixed(2).padStart(7)} ${(r.pct).toFixed(0).padStart(6)}%${flag}`);
  }
  console.log(`\n  Totals: revenue $${totalRev.toFixed(2)}, cost $${totalCost.toFixed(2)}, profit $${totalProfit.toFixed(2)} (avg ${(totalCost>0?(totalProfit/totalCost)*100:0).toFixed(0)}% over cost)`);
  if (noCost) console.log(`  (${noCost} active items skipped — no priceable FazerCards offer)`);
}

async function main() {
  if (!isFazerConfigured()) { console.error("FAZER_API_KEY not set"); process.exit(1); }
  for (const s of ["mobile-legends-kh", "free-fire-kh", "magic-chess-go-go-kh"]) await report(s);
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
