import { PrismaClient } from '@prisma/client';
const snap = require('../../data/kiraga-prices-latest.json');

// Correct the sign error: target = kira - 0.01 (user rule), never below cost,
// fall back to kira (equal) when undercutting isn't profitable, keep current
// only when even equal pricing would lose money.
const ITEMS: Array<{ slug: string; name: string; num: number }> = [
  { slug: 'honor-of-kings', name: '80 Tokens', num: 80 },
  { slug: 'pubg-mobile-auto', name: '60 UC', num: 60 },
  { slug: 'pubg-mobile-auto', name: '325 UC', num: 325 },
  { slug: 'pubg-mobile-auto', name: '8100 UC', num: 8100 },
  { slug: 'pubg-mobile-auto', name: '60 WOW Coins', num: 60 },
  { slug: 'pubg-mobile-auto', name: '8100 WOW Coins', num: 8100 },
  { slug: 'valorant-kh', name: '475 VP', num: 475 },
  { slug: 'valorant-kh', name: '1000 VP', num: 1000 },
  { slug: 'valorant-kh', name: '2050 VP', num: 2050 },
  { slug: 'valorant-kh', name: '3650 VP', num: 3650 },
  { slug: 'valorant-kh', name: '5350 VP', num: 5350 },
  { slug: 'valorant-kh', name: '11000 VP', num: 11000 },
  { slug: 'free-fire-indonesia', name: '50 Diamonds', num: 50 },
  { slug: 'free-fire-indonesia', name: '355 Diamonds', num: 355 },
  { slug: 'free-fire-indonesia', name: '720 Diamonds', num: 720 },
  { slug: 'free-fire-indonesia', name: '1450 Diamonds', num: 1450 },
  { slug: 'free-fire-indonesia', name: '2180 Diamonds', num: 2180 },
  { slug: 'free-fire-indonesia', name: '3640 Diamonds', num: 3640 },
  { slug: 'blood-strike', name: '51 BC', num: 51 },
  { slug: 'free-fire-kh', name: '100 Diamonds', num: 100 },
];

async function main() {
  const p = new PrismaClient();
  for (const it of ITEMS) {
    const game = await p.game.findUnique({ where: { slug: it.slug }, select: { id: true } });
    if (!game) continue;
    const pkg = await p.product.findFirst({ where: { gameId: game.id, name: it.name, active: true } });
    if (!pkg) continue;
    const cost = Number(pkg.costUsd ?? 0);
    if (cost <= 0) continue;
    const cands: number[] = [];
    for (const o of snap.games[it.slug] ?? []) {
      const m = (o.label as string).replace(/,/g, '').match(/^(\d+)/);
      if (m && parseInt(m[1], 10) === it.num) cands.push(o.price as number);
    }
    if (!cands.length) continue;
    const kira = Math.min(...cands);
    let target: number | null = Math.round((kira - 0.01) * 100) / 100;
    let mode = 'cheaper';
    if (target <= cost) {
      target = kira;
      mode = 'equal';
      if (target <= cost) {
        console.log(`KEEP ${it.slug} | ${it.name} | $${Number(pkg.priceUsd).toFixed(2)} (cost $${cost.toFixed(2)} blocks any profit at kira $${kira})`);
        continue;
      }
    }
    const margin = (target - cost) / target;
    await p.product.update({ where: { id: pkg.id }, data: { priceUsd: target, lockedMarginPct: margin } });
    console.log(`FIX(${mode}) ${it.slug} | ${it.name} | $${Number(pkg.priceUsd).toFixed(2)} -> $${target.toFixed(2)} | kira $${kira.toFixed(2)} | cost $${cost.toFixed(2)} | margin ${(margin * 100).toFixed(1)}%`);
  }
  await p.$disconnect();
}
main();
