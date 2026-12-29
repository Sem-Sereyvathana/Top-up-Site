import { PrismaClient } from '@prisma/client';
import { b2gProducts } from '../../lib/bay2game';
import fs from 'node:fs';

// Rule per user:
//   - game covered by Kiraga  -> price at kiraga - 0.01 (cheaper than Kiraga)
//   - game NOT covered by Kiraga -> price at sabay - 0.01 (match SabayStore)
// Both only when profitable (target > live supplier cost). Never touch below cost.
const sabay = JSON.parse(fs.readFileSync('data/sabay-prices-latest.json', 'utf-8'));

const KIRAGA_SLUGS = new Set([
  'honor-of-kings', 'pubg-mobile-auto', 'zepeto', 'blood-strike', 'free-fire-kh',
  'free-fire-indonesia', 'mobile-legends-kh', 'mobile-legends-indonesia',
  'mobile-legends-singapore', 'mobile-legends-philippines', 'valorant-kh',
  'delta-force', 'honkai-star-rail-global', 'genshin-impact-global', 'magic-chess-go-go-kh',
]);

async function main() {
  const p = new PrismaClient();
  const APPLY = process.argv.includes('--apply');
  const products = await p.product.findMany({
    where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } },
    include: { game: { select: { slug: true, supplierSlug: true } } },
  });

  // live B2G costs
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
    const slug = prod.game.slug;
    const liveCost = live.get(prod.game.supplierSlug!)?.get(prod.supplierOfferId!);
    const cost = liveCost != null && liveCost > 0 ? liveCost : Number(prod.costUsd ?? 0);
    if (cost <= 0) continue;

    let target: number | null = null;
    let source = '';
    if (KIRAGA_SLUGS.has(slug)) continue; // handled by the Kiraga pass already
    const offers = sabay.games?.[slug];
    if (!offers?.length) continue;
    // match by leading number + unit word, else exact name
    let k = 0;
    const mine = String(prod.name).toLowerCase().replace(/,/g, '').trim();
    for (const o of offers) {
      const theirs = String(o.name).toLowerCase().replace(/,/g, '').trim();
      if (theirs === mine) { k = o.price; break; }
      const mn = mine.match(/^(\d+\.?\d*)\s*(.+)$/);
      const on = theirs.match(/^(\d+\.?\d*)\s*(.+)$/);
      if (mn && on && mn[1] === on[1] && mn[2] === on[2]) { k = o.price; break; }
    }
    if (!k || k <= 0) continue;
    source = 'sabay';
    const undercut = Math.round((k - 0.01) * 100) / 100;
    if (undercut > cost) {
      target = undercut; source += ' -0.01';
    } else if (k > cost) {
      target = k; source += ' (equal)';
    } else {
      console.log(`BLOCKED ${slug} | ${prod.name} | sabay $${k.toFixed(2)} <= cost $${cost.toFixed(2)}`);
      continue;
    }
    if (Math.abs(prod.priceUsd - target) < 0.005) continue;
    const margin = (target - cost) / target;
    console.log(`${APPLY ? 'SET' : 'PLAN'} ${slug} | ${prod.name} | $${Number(prod.priceUsd).toFixed(2)} -> $${target.toFixed(2)} (${source}) | cost $${cost.toFixed(2)} | margin ${(margin * 100).toFixed(1)}%`);
    if (APPLY) {
      await p.product.update({ where: { id: prod.id }, data: { priceUsd: target, costUsd: cost, lockedMarginPct: margin } });
      changed++;
    }
  }
  console.log(APPLY ? `APPLIED ${changed}` : 'DRY RUN (add --apply)');
  await p.$disconnect();
}
main();
