// PUBGM 3 price fixes (approved 2026-12-31): beat Kiraga with live pubgm lane costs.
// Prime 1 Month -> 0.86, Upgrade Firearms pack -> 2.78, First Purchase Pack -> 0.99.
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const FIXES: Array<[string, number]> = [
  ['Prime (1 Month)', 0.86],
  ['Upgradable Firearm Materials Pack', 2.78],
  ['First Purchase Pack', 0.99],
];
const COSTS: Record<string, number> = {
  'Prime (1 Month)': 0.85,
  'Upgradable Firearm Materials Pack': 2.55,
  'First Purchase Pack': 0.85,
};

async function main() {
  const g = await prisma.game.findUnique({ where: { slug: 'pubg-mobile-auto' } });
  if (!g) return;
  for (const [name, price] of FIXES) {
    const p = await prisma.product.findFirst({ where: { gameId: g.id, name, active: true } });
    if (!p) { console.log('no row:', name); continue; }
    const cost = COSTS[name];
    if (price < cost * 1.01) { console.log(`cost-protected ${name}`); continue; }
    const margin = Math.round(((price - cost) / price) * 10000) / 10000;
    console.log(`${name.padEnd(38)} $${p.priceUsd} -> $${price} | cost $${cost} | margin ${(margin * 100).toFixed(1)}%`);
    await prisma.product.update({ where: { id: p.id }, data: { priceUsd: price, costUsd: cost, lockedMarginPct: margin } });
  }
  console.log('done');
}
main().finally(() => prisma.$disconnect());
