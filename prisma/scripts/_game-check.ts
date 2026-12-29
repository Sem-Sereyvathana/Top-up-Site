import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  for (const slug of ['eafc-mobile-kh', 'honkai-impact-3rd-kh', 'mobile-legends-adventure']) {
    const g = await p.game.findUnique({ where: { slug }, select: { id: true, supplierSlug: true } });
    console.log(slug, g ? 'supplier=' + g.supplierSlug : 'NOT IN DB');
    if (g) {
      const n = await p.product.count({ where: { gameId: g.id, active: true, supplierOfferId: { not: null } } });
      const n2 = await p.product.count({ where: { gameId: g.id, active: true } });
      console.log('  active w/ supplier:', n, '| active total:', n2);
    }
  }
  await p.$disconnect();
}
main();
