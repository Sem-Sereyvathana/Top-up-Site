import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  const g = await p.game.findUnique({ where: { slug: 'free-fire-kh' }, select: { id: true } });
  const pkgs = await p.product.findMany({
    where: { gameId: g!.id, name: { contains: 'Weekly' } },
    select: { name: true, supplierOfferId: true, costUsd: true, priceUsd: true, active: true },
  });
  for (const k of pkgs) {
    console.log(`${k.name} | offer=${k.supplierOfferId} | $${Number(k.priceUsd).toFixed(2)} | active=${k.active}`);
  }
  await p.$disconnect();
}
main();
