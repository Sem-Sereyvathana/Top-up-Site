import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  const NAMES = ['312 Diamond', '361 Diamond', '636 Diamond', '1049 Diamond', '1135 Diamond', '1755 Diamond', '2538 Diamond'];
  const g = await p.game.findUnique({ where: { slug: 'mobile-legends-kh' }, select: { id: true } });
  for (const name of NAMES) {
    const pkgs = await p.product.findMany({
      where: { gameId: g!.id, name, active: false },
      include: { _count: { select: { orders: true, orderItems: true } } },
    });
    for (const k of pkgs) {
      console.log(`${k.name} | orders=${k._count.orders} | orderItems=${k._count.orderItems} | old offer=${k.supplierOfferId?.slice(0, 50)}`);
    }
  }
  await p.$disconnect();
}
main();
