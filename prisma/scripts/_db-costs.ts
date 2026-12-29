import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  for (const slug of ['honor-of-kings', 'pubg-mobile-auto', 'zepeto', 'blood-strike', 'free-fire-kh']) {
    const game = await p.game.findUnique({ where: { slug }, select: { id: true, supplierSlug: true } });
    if (!game) continue;
    const pkgs = await p.product.findMany({ where: { gameId: game.id, active: true, supplierOfferId: { not: null } }, select: { name: true, priceUsd: true, costUsd: true, supplierOfferId: true } });
    console.log('== ' + slug + ' (supplier=' + game.supplierSlug + ')');
    for (const k of pkgs) console.log('  ' + k.name + ' | $' + Number(k.priceUsd).toFixed(2) + ' | cost ' + (k.costUsd != null ? Number(k.costUsd).toFixed(2) : '-') + ' | ' + k.supplierOfferId);
  }
  await p.$disconnect();
}
main();
