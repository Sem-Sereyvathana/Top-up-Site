import { PrismaClient } from '@prisma/client';

const sabay = require('../../data/sabay-prices-latest.json');

async function main() {
  const p = new PrismaClient();
  const APPLY = process.argv.includes('--apply');
  const g = await p.game.findUnique({ where: { slug: 'honkai-impact-3rd-kh' }, select: { id: true } });
  if (!g) return;
  const pkgs = await p.product.findMany({ where: { gameId: g.id, active: true } });
  const offers = sabay.games['honkai-impact-3rd-kh'];
  for (const pkg of pkgs) {
    const mine = pkg.name.toLowerCase().replace(/,/g, '').trim();
    const match = offers.find((o: any) => o.name.toLowerCase().replace(/,/g, '').trim() === mine);
    if (!match) { console.log('NO MATCH: ' + pkg.name); continue; }
    const cost = Number(pkg.costUsd ?? 0);
    const undercut = Math.round((match.price - 0.01) * 100) / 100;
    if (undercut <= cost) { console.log(`BLOCKED ${pkg.name} sabay $${match.price} <= cost $${cost}`); continue; }
    const margin = (undercut - cost) / undercut;
    console.log(`SET ${pkg.name} | $${Number(pkg.priceUsd).toFixed(2)} -> $${undercut.toFixed(2)} | cost $${cost.toFixed(2)} | margin ${(margin * 100).toFixed(1)}%`);
    if (APPLY) await p.product.update({ where: { id: pkg.id }, data: { priceUsd: undercut, lockedMarginPct: margin } });
  }
  console.log(APPLY ? 'APPLIED' : 'DRY RUN');
  await p.$disconnect();
}
main();
