/**
 * Dry-run check: for every game, list which single packs (1x bases) have
 * detected multiples, i.e. what would cascade when you change the base's
 * price in the admin Products page. Writes nothing.
 */
import { PrismaClient } from "@prisma/client";
import { isSingleOfferBase, multipleOf, multipliedPrice } from "../../lib/multipackPricing";

const prisma = new PrismaClient();

async function main() {
  const games = await prisma.game.findMany({
    where: { active: true },
    select: { id: true, name: true, slug: true },
    orderBy: { name: "asc" },
  });

  for (const g of games) {
    const products = await prisma.product.findMany({
      where: { gameId: g.id },
      select: { id: true, name: true, priceUsd: true, supplierOfferId: true },
      orderBy: { name: "asc" },
    });
    const bases = products.filter((p) => isSingleOfferBase(p.supplierOfferId));
    if (!bases.length) {
      console.log(`\n=== ${g.name}: no single-offer packs (nothing can cascade) ===`);
      continue;
    }
    console.log(`\n=== ${g.name} ===`);
    for (const b of bases) {
      const mults = products
        .map((p) => ({ p, n: multipleOf(p.supplierOfferId, b.supplierOfferId!) }))
        .filter((x) => x.n !== null) as { p: (typeof products)[number]; n: number }[];
      if (!mults.length) continue;
      console.log(`  ${b.name} ($${b.priceUsd.toFixed(2)}) →`);
      for (const { p, n } of mults.sort((a, b) => a.n - b.n)) {
        console.log(
          `      ${n}x → ${p.name}: would become $${multipliedPrice(b.priceUsd, n).toFixed(2)} (now $${p.priceUsd.toFixed(2)})`
        );
      }
    }
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
