import { PrismaClient } from '@prisma/client';
import { b2gProducts } from "../../lib/bay2game";

async function main() {
  const p = new PrismaClient();
  const APPLY = process.argv.includes('--apply');
  const products = await p.product.findMany({
    where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } },
    include: { game: { select: { slug: true, supplierSlug: true } } },
  });

  const games = [...new Set(products.map(x => x.game.supplierSlug!))];
  const live = new Map<string, Map<string, number>>();
  for (const gc of games) {
    try {
      const list = await b2gProducts(gc);
      live.set(gc, new Map(list.map(x => [x.product_code, x.sell_price])));
    } catch {
      live.set(gc, new Map());
    }
    await new Promise(r => setTimeout(r, 400));
  }

  let changed = 0, total = 0;
  for (const prod of products) {
    const gc = prod.game.supplierSlug!;
    const cost = live.get(gc)?.get(prod.supplierOfferId!);
    if (cost == null) continue;
    total++;
    const cur = Number(prod.costUsd ?? -1);
    if (Math.abs(cur - cost) >= 0.005) {
      changed++;
      console.log(`COST ${prod.game.slug} | ${prod.name} | $${cur.toFixed(2)} -> $${cost.toFixed(2)}`);
      if (APPLY) await p.product.update({ where: { id: prod.id }, data: { costUsd: cost } });
    }
  }
  console.log(`${changed}/${total} costs differ from live${APPLY ? ' — APPLIED' : ' — DRY RUN (add --apply)'}`);
  await p.$disconnect();
}
main();
