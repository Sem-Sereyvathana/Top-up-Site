import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  const g = await p.game.findUnique({ where: { slug: 'mobile-legends-kh' }, select: { id: true } });
  const pkgs = await p.product.findMany({
    where: { gameId: g!.id, active: true, name: { in: ['55 Diamonds', '56 Diamonds', '86 Diamonds'] } },
    select: { name: true, supplierOfferId: true, costUsd: true, priceUsd: true },
  });
  console.log(pkgs);
  await p.$disconnect();
}
main();
