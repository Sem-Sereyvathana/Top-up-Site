import { PrismaClient } from '@prisma/client';
import { b2gProducts } from "../../lib/bay2game";
const snap = require('../../data/kiraga-prices-latest.json');

// Full correction pass against REAL (parent-only) Kiraga prices.
// Target = kira - 0.01 where profitable; kira (equal) if undercut isn't;
// leave unchanged when even equal pricing would lose money.
const SLUGMAP: Record<string, string> = {
  'honor-of-kings': 'honor-of-kings', 'pubg-mobile-auto': 'pubg-mobile-auto', 'zepeto': 'zepeto',
  'blood-strike': 'blood-strike', 'free-fire-kh': 'free-fire-kh', 'free-fire-indonesia': 'free-fire-indonesia',
  'mobile-legends-kh': 'mobile-legends-kh', 'mobile-legends-indonesia': 'mobile-legends-indonesia',
  'mobile-legends-singapore': 'mobile-legends-singapore', 'mobile-legends-philippines': 'mobile-legends-philippines',
  'valorant-kh': 'valorant-kh', 'delta-force': 'delta-force',
  'honkai-star-rail-global': 'honkai-star-rail-global', 'genshin-impact-global': 'genshin-impact-global',
  'magic-chess-go-go-kh': 'magic-chess-go-go-kh',
};

async function main() {
  const p = new PrismaClient();
  const APPLY = process.argv.includes('--apply');
  const products = await p.product.findMany({
    where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } },
    include: { game: { select: { slug: true, supplierSlug: true } } },
  });

  // live B2G costs (fresh, not DB-stale)
  const games = [...new Set(products.map(x => x.game.supplierSlug!))];
  const live = new Map<string, Map<string, number>>();
  for (const gc of games) {
    try {
      const list = await b2gProducts(gc);
      live.set(gc, new Map(list.map(x => [x.product_code, x.sell_price])));
    } catch { live.set(gc, new Map()); }
    await new Promise(r => setTimeout(r, 400));
  }

  let changed = 0;
  for (const prod of products) {
    const kslug = SLUGMAP[prod.game.slug];
    if (!kslug || !snap.games[kslug]) continue;
    const m = String(prod.name).replace(/,/g, '').match(/^(\d+)/);
    if (!m) continue;
    const num = parseInt(m[1], 10);
    const cands: number[] = [];
    for (const o of snap.games[kslug] as Array<{ label: string; price: number }>) {
      const om = o.label.replace(/,/g, '').match(/^(\d+)/);
      if (om && parseInt(om[1], 10) === num) cands.push(o.price);
    }
    if (!cands.length) continue;
    const kira = Math.min(...cands);
    const liveCost = live.get(prod.game.supplierSlug!)?.get(prod.supplierOfferId!);
    const cost = liveCost != null && liveCost > 0 ? liveCost : Number(prod.costUsd ?? 0);
    if (cost <= 0) continue;

    if (prod.priceUsd <= kira + 0.005 && prod.priceUsd >= kira - 0.005) continue; // already equal
    if (prod.priceUsd <= kira + 0.005) continue; // already cheaper

    let target = Math.round((kira - 0.01) * 100) / 100;
    let mode = 'cheaper';
    if (target <= cost) {
      target = kira;
      mode = 'equal';
      if (target <= cost) {
        console.log(`BLOCKED ${prod.game.slug} | ${prod.name} | ours $${Number(prod.priceUsd).toFixed(2)} vs kira $${kira.toFixed(2)} (cost $${cost.toFixed(2)} — no profitable move)`);
        continue;
      }
    }
    const margin = (target - cost) / target;
    console.log(`${APPLY ? 'FIX' : 'PLAN'}(${mode}) ${prod.game.slug} | ${prod.name} | $${Number(prod.priceUsd).toFixed(2)} -> $${target.toFixed(2)} | kira $${kira.toFixed(2)} | cost $${cost.toFixed(2)} | margin ${(margin * 100).toFixed(1)}%`);
    if (APPLY) {
      await p.product.update({ where: { id: prod.id }, data: { priceUsd: target, costUsd: cost, lockedMarginPct: margin } });
      changed++;
    }
  }
  console.log(APPLY ? `APPLIED ${changed}` : 'DRY RUN (add --apply)');
  await p.$disconnect();
}
main();
