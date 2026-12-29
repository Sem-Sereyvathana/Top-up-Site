import { PrismaClient } from '@prisma/client';

// Swap Blood Strike BC packages to the cheaper BLSTRIKE-* bonus lane
// ("X Gold (Y + Z Bonus)"). Prices stay a little above Kiraga per user's call —
// priced at supplier cost + small margin, not chasing Kiraga's price.
async function main() {
  const p = new PrismaClient();
  const SWAPS = [
    { name: '105 BC', code: 'BLSTRIKE-105', cost: 0.78, price: 0.86 },      // keep current price, cost drops $0.02
    { name: '320 BC', code: 'BLSTRIKE-320', cost: 2.33, price: 2.49 },      // keep current price, margin improves
    { name: '540 BC', code: 'BLSTRIKE-540', cost: 3.87, price: 4.12 },      // keep current price
    { name: '1100 BC', code: 'BLSTRIKE-1100', cost: 7.75, price: 8.24 },    // keep current price
    { name: '2260 BC', code: 'BLSTRIKE-2260', cost: 15.50, price: 16.35 },  // keep current price
    { name: '5800 BC', code: 'BLSTRIKE-5800', cost: 38.74, price: 40.72 },  // keep current price
  ];
  for (const s of SWAPS) {
    const game = await p.game.findUnique({ where: { slug: 'blood-strike' }, select: { id: true } });
    if (!game) continue;
    const pkg = await p.product.findFirst({ where: { gameId: game.id, name: s.name, active: true } });
    if (!pkg) { console.log('MISS ' + s.name); continue; }
    const margin = (s.price - s.cost) / s.price;
    await p.product.update({
      where: { id: pkg.id },
      data: { supplierOfferId: s.code, costUsd: s.cost, lockedMarginPct: margin },
    });
    console.log(`SWAP ${s.name} | offer ${pkg.supplierOfferId} -> ${s.code} | cost $${Number(pkg.costUsd).toFixed(2)} -> $${s.cost.toFixed(2)} | price stays $${s.price.toFixed(2)} | margin ${(margin * 100).toFixed(1)}%`);
  }
  console.log('DONE');
  await p.$disconnect();
}
main();
