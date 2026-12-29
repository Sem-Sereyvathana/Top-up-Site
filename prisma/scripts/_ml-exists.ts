import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  const g = await p.game.findUnique({ where: { slug: 'mobile-legends-kh' }, select: { id: true } });
  const pkgs = await p.product.findMany({
    where: { gameId: g!.id, name: { in: ['312 Diamond', '361 Diamond', '636 Diamond', '1049 Diamond', '1135 Diamond', '1755 Diamond', '2538 Diamond'] } },
    select: { name: true, active: true, supplierOfferId: true, priceUsd: true },
  });
  for (const k of pkgs) {
    console.log(`${k.name} | active=${k.active} | offer=${k.supplierOfferId} | $${Number(k.priceUsd).toFixed(2)}`);
  }
  await p.$disconnect();
}
main();
