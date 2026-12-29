import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  const g = await p.game.findUnique({ where: { slug: 'mobile-legends-kh' }, select: { id: true } });
  const pkgs = await p.product.findMany({
    where: { gameId: g!.id, active: true },
    select: { name: true, supplierOfferId: true, costUsd: true, priceUsd: true, amount: true },
    orderBy: { sortOrder: 'asc' },
  });
  for (const k of pkgs) {
    console.log(`${k.name} | $${Number(k.priceUsd).toFixed(2)} | cost $${k.costUsd != null ? Number(k.costUsd).toFixed(2) : '-'} | offer=${k.supplierOfferId} | amount=${k.amount}`);
  }
  await p.$disconnect();
}
main();
