import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  const games = await p.game.findMany({
    select: {
      id: true, slug: true, name: true, active: true,
      _count: { select: { products: true, orders: true } },
    },
    orderBy: { name: 'asc' },
  });
  for (const g of games) {
    console.log(`${g.slug} | ${g.name} | active=${g.active} | products=${g._count.products} | orders=${g._count.orders}`);
  }
  await p.$disconnect();
}
main();
