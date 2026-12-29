import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  const HIDE = [
    { slug: 'zepeto', names: ['29 ZEMS', '60 ZEMS', '196 ZEMS', '21000 Coins', '38900 Coins', '62800 Coins', '234000 Coins'] },
    { slug: 'free-fire-kh', names: ['25 Diamonds'] },
  ];
  for (const h of HIDE) {
    const game = await p.game.findUnique({ where: { slug: h.slug }, select: { id: true } });
    if (!game) continue;
    for (const name of h.names) {
      const pkg = await p.product.findFirst({
        where: { gameId: game.id, name, active: true },
        include: { _count: { select: { orders: true, orderItems: true } } },
      });
      if (!pkg) { console.log('MISSING ' + h.slug + ' | ' + name); continue; }
      const hist = pkg._count.orders + pkg._count.orderItems;
      console.log(`${h.slug} | ${name} | $${Number(pkg.priceUsd).toFixed(2)} | orderHistory=${hist}`);
    }
  }
  await p.$disconnect();
}
main();
