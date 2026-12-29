import { PrismaClient } from '@prisma/client';

// Per user: delete games we don't/won't sell. All are inactive or unused:
//  - ea-fc-mobile-kh (active but user says we don't have anything for it)
//  - call-of-duty-mobile-in, call-of-duty-mobile (inactive)
//  - magic-chess-go-go-ru (inactive)
//  - mobile-legends (inactive "Coming Soon" card)
//  - free-fire (inactive "Coming Soon" card)
//  - pubg-mobile (inactive "Coming Soon" card)
async function main() {
  const p = new PrismaClient();
  const SLUGS = [
    'ea-fc-mobile-kh',
    'call-of-duty-mobile-in',
    'call-of-duty-mobile',
    'magic-chess-go-go-ru',
    'mobile-legends',
    'free-fire',
    'pubg-mobile',
  ];
  for (const slug of SLUGS) {
    const g = await p.game.findUnique({
      where: { slug },
      select: { id: true, name: true, _count: { select: { products: true, orders: true } } },
    });
    if (!g) { console.log('MISS ' + slug); continue; }
    const ordersOnProducts = await p.orderItem.count({ where: { productId: { in: (await p.product.findMany({ where: { gameId: g.id }, select: { id: true } })).map(x => x.id) } } });
    console.log(`${slug} | ${g.name} | products=${g._count.products} | gameOrders=${g._count.orders} | orderItems=${ordersOnProducts}`);
  }
  await p.$disconnect();
}
main();
