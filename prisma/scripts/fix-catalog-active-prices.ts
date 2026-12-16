/**
 * Narrow follow-up to sync-pure-fazercards-catalog.ts. Fixes exactly two
 * problems and nothing else:
 *
 *   1. PURE DIAMOND packages that already have a price above cost but are
 *      switched off -> activate them, so the FazerCards-backed catalog is live.
 *   2. Any ACTIVE product selling at $0 (or below its FazerCards cost) ->
 *      give it a safe price (cost * MARKUP) so it can never sell for free.
 *
 * Everything else is left completely alone — weekly passes, memberships,
 * multi-packs, level-up/battle bundles, and inactive items are NOT activated.
 * That honours "keep weekly as it is".
 *
 * DRY RUN by default. Apply with --apply.
 */
import { PrismaClient } from "@prisma/client";
import { readOffers, partsFor, isFazerConfigured } from "../../lib/fazercards";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const MARKUP = 1.2;
const r2 = (n: number) => Math.round(n * 100) / 100;

const SLUGS = ["mobile-legends-kh", "free-fire-kh", "magic-chess-go-go-kh"];

/** Matches ONLY pure single diamond offers: "25_diamonds", "156_16_diamonds". */
function isPureDiamond(offerId: string): boolean {
  return /^\d+(_\d+)?_diamonds?$/i.test(offerId.trim());
}

async function main() {
  if (!isFazerConfigured()) { console.error("FAZER_API_KEY not set."); process.exit(1); }

  for (const slug of SLUGS) {
    const game = await prisma.game.findUnique({
      where: { slug },
      select: { id: true, name: true, supplierSlug: true },
    });
    if (!game?.supplierSlug) continue;
    console.log(`\n${"=".repeat(60)}\n${game.name} (${slug})\n${"=".repeat(60)}`);

    const offers = await readOffers(game.supplierSlug, "topup");
    const products = await prisma.product.findMany({
      where: { gameId: game.id },
      select: { id: true, name: true, priceUsd: true, active: true, supplierOfferId: true },
      orderBy: { name: "asc" },
    });

    const costOf = (offerId: string): number | null => {
      let c = 0;
      for (const part of partsFor(game.supplierSlug!, offerId)) {
        if (part.kind !== "topup") continue;
        const o = offers.get(part.offerId);
        if (!o) return null;
        c += o.cost;
      }
      return c;
    };

    let activated = 0, priced = 0, skipped = 0;

    for (const p of products) {
      if (!p.supplierOfferId) { skipped++; continue; }
      const cost = costOf(p.supplierOfferId);
      if (cost === null) { console.log(`  ⚠️  bad offer ${p.name} [${p.supplierOfferId}] — skipped`); skipped++; continue; }

      const pureDiamond = isPureDiamond(p.supplierOfferId);

      // (1) pure diamond, priced above cost, but switched off -> activate
      if (pureDiamond && p.priceUsd > cost && !p.active) {
        console.log(`  ${APPLY ? "🔛" : "·"} activate ${p.name} ($${p.priceUsd})`);
        if (APPLY) await prisma.product.update({ where: { id: p.id }, data: { active: true } });
        activated++;
        continue;
      }

      // (2) ACTIVE but selling at/below cost -> give it a safe price
      if (p.active && p.priceUsd <= cost) {
        const price = r2(cost * MARKUP);
        console.log(`  ${APPLY ? "💰" : "·"} price ${p.name}: $${p.priceUsd} -> $${price} (cost $${cost.toFixed(2)})`);
        if (APPLY) await prisma.product.update({ where: { id: p.id }, data: { priceUsd: price } });
        priced++;
        continue;
      }

      skipped++;
    }

    console.log(`\n${APPLY ? "APPLIED" : "DRY RUN"} — ${activated} activated, ${priced} priced, ${skipped} left alone.`);
  }
  console.log(`\n${APPLY ? "Done." : "Dry run. Re-run with --apply."}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
