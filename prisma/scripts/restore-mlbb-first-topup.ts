/**
 * One-off: restore the four MLBB First Top-Up Bonus packages.
 * My earlier catalog sync deleted them as "passy" offers — wrong: each is a
 * PURE single FazerCards offer, and the storefront has built-in first-top-up
 * handling (confirmation dialog + "N + N Diamonds" label) keyed off exactly
 * these offer ids.
 *
 *   offer 50_5_diamonds_first_top_up_bonus    -> sells as "50 + 50 Diamonds"
 *   offer 150_15_diamonds_first_top_up_bonus  -> "150 + 150 Diamonds"
 *   offer 250_25_diamonds_first_top_up_bonus  -> "250 + 250 Diamonds"
 *   offer 500_65_diamonds_first_top_up_bonus  -> "500 + 500 Diamonds"
 *
 * (FazerCards' offer name shows the small trial bonus (50+5); Moonton's
 * first-recharge promo doubles the base for first-time accounts, which is
 * what the storefront displays — hence "500 + 500" from the 500_65 offer.)
 *
 * Pricing: Kira's actual listed price for the same pack, minus 5%,
 * floored at live FazerCards cost x 1.10 so it can never sell at a loss:
 *   50+50   Kira $0.85   150+150  Kira $2.49
 *   250+250 Kira $3.85   500+500  Kira $7.75
 *
 * Idempotent — skips offers that already have a product. DRY RUN by default,
 * --apply to insert.
 */
import { PrismaClient } from "@prisma/client";
import { readOffers } from "../../lib/fazercards";

const prisma = new PrismaClient();
const UNDERCUT = 0.05;
const FLOOR_MARKUP = 1.1;
const r2 = (n: number) => Math.round(n * 100) / 100;

const PACKS: { offer: string; base: number; bonus: number; kira: number }[] = [
  { offer: "50_5_diamonds_first_top_up_bonus", base: 50, bonus: 50, kira: 0.85 },
  { offer: "150_15_diamonds_first_top_up_bonus", base: 150, bonus: 150, kira: 2.49 },
  { offer: "250_25_diamonds_first_top_up_bonus", base: 250, bonus: 250, kira: 3.85 },
  { offer: "500_65_diamonds_first_top_up_bonus", base: 500, bonus: 500, kira: 7.75 },
];

async function main() {
  const game = await prisma.game.findUnique({
    where: { slug: "mobile-legends-kh" },
    select: { id: true, name: true, supplierSlug: true },
  });
  if (!game?.supplierSlug) { console.log("game/supplier not found"); return; }

  const offers = await readOffers(game.supplierSlug, "topup");
  const APPLY = process.argv.includes("--apply");
  const maxSort = await prisma.product.aggregate({ where: { gameId: game.id }, _max: { sortOrder: true } });
  let nextSort = (maxSort._max.sortOrder ?? 0) + 1;

  for (const pack of PACKS) {
    const name = `${pack.base} + ${pack.bonus} Diamonds (First Top-Up Bonus)`;
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId: pack.offer } });
    if (existing) {
      console.log(`=  exists: ${name} $${existing.priceUsd} active=${existing.active}`);
      continue;
    }
    const o = offers.get(pack.offer);
    if (!o) { console.log(`⚠️ FazerCards no longer offers ${pack.offer} — skipped`); continue; }

    const kiraPrice = r2(pack.kira * (1 - UNDERCUT));
    const floor = r2(o.cost * FLOOR_MARKUP);
    const price = Math.max(kiraPrice, floor);
    const tag = kiraPrice >= floor ? `kira-5%` : `floor`;
    if (price <= o.cost) { console.log(`❌ ${name}: computed $${price} ≤ cost $${o.cost} — skipped, would lose money`); continue; }

    console.log(`${APPLY ? "➕" : "·"} ${APPLY ? "create " : "would create "}${name} $${price} [${tag}, cost $${o.cost.toFixed(2)}, margin $${(price - o.cost).toFixed(2)}]`);
    if (APPLY) {
      await prisma.product.create({
        data: {
          gameId: game.id,
          name,
          amount: pack.base,
          bonus: pack.bonus,
          priceUsd: price,
          supplierOfferId: pack.offer,
          active: true,
          sortOrder: nextSort++,
        },
      });
    }
  }
  console.log(APPLY ? "\nDone." : "\nDry run. Re-run with --apply.");
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
