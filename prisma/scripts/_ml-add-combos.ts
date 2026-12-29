import { PrismaClient } from '@prisma/client';

// Add missing MLBB-KH sizes as combo packages (fulfilled as multi-part B2G orders).
// Prices = Kiraga - $0.01; lockedMarginPct set so the watcher holds them.
const COMBOS: Array<{ name: string; offer: string; cost: number; price: number }> = [
  { name: '14 Diamond', offer: 'MLBB_SGMY_14', cost: 0.22, price: 0.28 },
  { name: '50 Diamond', offer: 'MLBB_PH_22+2xMLBB_SGMY_14', cost: 0.76, price: 0.84 },
  { name: '110 Diamond', offer: '4xMLBB_PH_11+3xMLBB_PH_22', cost: 1.60, price: 1.84 },
  { name: '150 Diamond', offer: '2xMLBB_PH_56+MLBB_PH_11+MLBB_PH_22+MLBB_PH_5', cost: 2.18, price: 2.48 },
  { name: '250 Diamond', offer: '3xMLBB_PH_56+3xMLBB_PH_22+MLBB_PH_11+MLBB_PH_5', cost: 3.63, price: 4.08 },
  { name: '312 Diamond', offer: 'MLBB_165+MLBB_86+MLBB_PH_56+MLBB_PH_5', cost: 4.52, price: 4.74 },
  { name: '361 Diamond', offer: 'MLBB_86+5xMLBB_PH_22+MLBB_165', cost: 5.23, price: 5.48 },
  { name: '500 Diamond', offer: '3xMLBB_165+MLBB_PH_5', cost: 7.22, price: 8.28 },
  { name: '636 Diamond', offer: 'MLBB_55+MLBB_565+MLBB_PH_11+MLBB_PH_5', cost: 8.90, price: 9.34 },
  { name: '792 Diamond', offer: '2xMLBB_86+MLBB_565+MLBB_55', cost: 11.16, price: 11.34 },
  { name: '1049 Diamond', offer: 'MLBB_565+2xMLBB_165+2xMLBB_55+2xMLBB_PH_22', cost: 14.86, price: 15.44 },
  { name: '1135 Diamond', offer: '2xMLBB_565+MLBB_PH_5', cost: 15.80, price: 16.48 },
  { name: '1755 Diamond', offer: '3xMLBB_565+MLBB_PH_5+MLBB_55', cost: 24.46, price: 25.48 },
  { name: '2538 Diamond', offer: 'MLBB_86+5xMLBB_PH_11+MLBB_PH_2398', cost: 34.66, price: 35.99 },
];

async function main() {
  const p = new PrismaClient();
  const APPLY = process.argv.includes('--apply');
  const game = await p.game.findUnique({ where: { slug: 'mobile-legends-kh' }, select: { id: true } });
  if (!game) throw new Error('no game');
  const sibling = await p.product.findFirst({ where: { gameId: game.id, supplierOfferId: { not: null } }, orderBy: { sortOrder: 'asc' }, select: { imageUrl: true } });
  let added = 0;
  for (const c of COMBOS) {
    const existing = await p.product.findFirst({ where: { gameId: game.id, name: c.name }, include: { _count: { select: { orders: true, orderItems: true } } } });
    if (existing) {
      // Reuse the old row (dead Fazer-lane combo, verified zero orders) —
      // swap it onto the B2G combo spec rather than creating a duplicate.
      const margin = (c.price - c.cost) / c.price;
      console.log(`REUSE ${c.name} | $${c.price.toFixed(2)} | cost $${c.cost.toFixed(2)} | m=${(margin * 100).toFixed(1)}% | ${c.offer}`);
      if (APPLY) {
        await p.product.update({
          where: { id: existing.id },
          data: { active: true, supplierOfferId: c.offer, costUsd: c.cost, priceUsd: c.price, lockedMarginPct: margin },
        });
        added++;
      }
      continue;
    }
    const margin = (c.price - c.cost) / c.price;
    console.log(`ADD ${c.name} | $${c.price.toFixed(2)} | cost $${c.cost.toFixed(2)} | m=${(margin*100).toFixed(1)}% | ${c.offer}`);
    if (APPLY) {
      await p.product.create({ data: {
        gameId: game.id, name: c.name, amount: parseInt(c.name, 10), bonus: 0,
        priceUsd: c.price, costUsd: c.cost, lockedMarginPct: margin,
        supplierOfferId: c.offer, active: true,
        sortOrder: 500 + COMBOS.indexOf(c),
        imageUrl: sibling?.imageUrl ?? null,
      }});
      added++;
    }
  }
  console.log(APPLY ? `APPLIED ${added}` : 'DRY RUN (add --apply)');
  await p.$disconnect();
}
main();
