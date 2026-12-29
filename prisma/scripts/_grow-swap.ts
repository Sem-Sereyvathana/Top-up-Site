import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  const game = await p.game.findUnique({ where: { slug: 'growtopia' }, select: { id: true } });
  if (!game) {
    console.log('no growtopia game');
    return;
  }
  const pkg = await p.product.findFirst({ where: { gameId: game.id, name: "Chest O' Gems", active: true } });
  if (!pkg) {
    console.log('miss Chest O\' Gems');
    return;
  }
  // swap to the cheaper GROWTOPIA_Chest_o'_Gems code ($1.58 vs $2.57)
  await p.product.update({
    where: { id: pkg.id },
    data: { supplierOfferId: "GROWTOPIA_Chest_o'_Gems", costUsd: 1.58 },
  });
  console.log(`SWAP Chest O' Gems: offer ${pkg.supplierOfferId} -> GROWTOPIA_Chest_o'_Gems | cost $${Number(pkg.costUsd).toFixed(2)} -> $1.58`);
  await p.$disconnect();
}
main();
