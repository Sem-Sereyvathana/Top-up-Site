import { PrismaClient } from '@prisma/client';
import { b2gProducts } from "../../lib/bay2game";

const snap = require('../../data/kiraga-prices-latest.json');

async function main() {
  const p = new PrismaClient();
  const products = await p.product.findMany({
    where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } },
    include: { game: { select: { slug: true, supplierSlug: true } } },
  });

  // kiraga cheapest offer per game (unit-comparable not needed: just show all)
  const games = [...new Set(products.map(x => x.game.supplierSlug!))];
  const live = new Map<string, Map<string, number>>();
  for (const gc of games) {
    try {
      const list = await b2gProducts(gc);
      live.set(gc, new Map(list.map(x => [x.product_code, x.sell_price])));
    } catch { live.set(gc, new Map()); }
    await new Promise(r => setTimeout(r, 400));
  }

  console.log('game | pkg | ours | liveCost | kiraBest | verdict');
  for (const prod of products) {
    const gc = prod.game.supplierSlug!;
    const cost = live.get(gc)?.get(prod.supplierOfferId!);
    if (cost == null) continue;
    // find kiraga match by same units+currency heuristic: any kira offer within this game whose price is closest... too fuzzy.
    // Instead: for known cost-protected slugs, use manual kira numbers from the scan output.
  }
  await p.$disconnect();
}
main();
