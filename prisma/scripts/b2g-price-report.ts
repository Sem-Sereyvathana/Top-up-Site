// STEP 2 (read-only): per-product price comparison for matched games.
// For each active product: current priceUsd/costUsd vs Bay2Game sell_price
// (= new cost). Flags margin changes and losses.
//
// Usage: npx tsx --env-file=.env prisma/scripts/b2g-price-report.ts
import { PrismaClient } from "@prisma/client";
import { b2gProducts } from "../../lib/bay2game";

const prisma = new PrismaClient();

// Same curated mapping as b2g-match-report.ts (kept in sync intentionally —
// the fulfillment switch will read Game.supplierSlug from the DB, not this list).
const SLUG_ALIASES: Record<string, string> = {
  "mobile-legends-kh": "mobilelegends_kh",
  "mobile-legends-indonesia": "mlbb_global",
  "mobile-legends-philippines": "mlbb_ph",
  "free-fire-kh": "freefire_kh",
  "free-fire-indonesia": "freefire_id",
  "free-fire-philippines": "freefire_sgmy",
  "free-fire-vietnam": "freefire_vn",
  "pubg-mobile": "pubgm",
  "pubg-mobile-auto": "pubgm",
  "8-ball-pool": "8_ball_pool",
  "blood-strike": "bloodstrike",
  "delta-force": "deltaforce",
  "growtopia": "growtopia",
  "honor-of-kings": "hok",
  "magic-chess-go-go-kh": "magic_chess_gogo",
  "sausage-man": "sausage_man",
  "stumble-guys": "Stumble_Guys",
  "zepeto": "zepeto",
  "valorant-kh": "valorant_kh",
  "league-of-legends-kh": "league_of_legends_kh",
  "wild-rift-kh": "wild_rift_kh",
};

interface B2gProduct {
  product_code: string;
  name: string;
  sell_price: number;
  status: string;
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

async function main() {
  const games = await prisma.game.findMany({
    where: { active: true, slug: { in: Object.keys(SLUG_ALIASES) } },
    select: { id: true, slug: true, name: true, products: { where: { active: true }, select: { name: true, priceUsd: true, costUsd: true, lockedMarginPct: true, supplierOfferId: true } }, },
    orderBy: { name: "asc" },
  });

  const cache = new Map<string, B2gProduct[]>();
  let totalMatched = 0, totalUnmatched = 0, losses = 0;
  let sumProfitNow = 0, sumProfitNew = 0;

  for (const g of games) {
    const code = SLUG_ALIASES[g.slug];
    if (!cache.has(code)) cache.set(code, await b2gProducts(code));
    const b2gProds = cache.get(code)!;
    const byCode = new Map(b2gProds.map((p) => [norm(p.product_code), p]));
    const byName = new Map(b2gProds.map((p) => [norm(p.name), p]));

    console.log(`\n=== ${g.name} -> ${code} (${b2gProds.length} Bay2Game products) ===`);
    console.log(`${"OUR PACKAGE".padEnd(34)} ${"PRICE".padStart(7)} ${"OLD COST".padStart(8)} ${"B2G COST".padStart(8)} ${"PROFIT NOW".padStart(10)} ${"PROFIT NEW".padStart(10)} ${"MARGIN NOW".padStart(10)}`);

    for (const p of g.products) {
      const match =
        (p.supplierOfferId ? byCode.get(norm(p.supplierOfferId)) : undefined) ??
        byName.get(norm(p.name));
      if (!match) {
        totalUnmatched++;
        console.log(`${p.name.padEnd(34)} $${p.priceUsd.toFixed(2).padStart(6)} ${"—".padStart(8)} ${"—".padStart(8)}  ⚠ no Bay2Game equivalent`);
        continue;
      }
      totalMatched++;
      const profitNow = p.priceUsd - (p.costUsd ?? 0);
      const profitNew = p.priceUsd - match.sell_price;
      const marginNow = p.priceUsd > 0 ? (profitNow / p.priceUsd) * 100 : 0;
      sumProfitNow += profitNow; sumProfitNew += profitNew;
      if (profitNew <= 0) losses++;
      const flag = profitNew <= 0 ? " ❌LOSS" : profitNew < profitNow * 0.9 ? " ⚠ thinner" : "";
      console.log(
        `${p.name.slice(0, 34).padEnd(34)} $${p.priceUsd.toFixed(2).padStart(6)} ${(p.costUsd ?? 0).toFixed(2).padStart(8)} ${match.sell_price.toFixed(2).padStart(8)} $${profitNow.toFixed(2).padStart(9)} $${profitNew.toFixed(2).padStart(9)} ${marginNow.toFixed(0).padStart(9)}%${flag}`
      );
    }
  }

  console.log(`\nTOTAL: ${totalMatched} matched, ${totalUnmatched} unmatched`);
  console.log(`Sum profit per one-of-each sale: now $${sumProfitNow.toFixed(2)} -> with Bay2Game cost $${sumProfitNew.toFixed(2)}`);
  console.log(`Loss-making at current prices: ${losses} products`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
