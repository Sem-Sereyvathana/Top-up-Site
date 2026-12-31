import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const game = await prisma.game.findUnique({ where: { slug: 'mobile-legends-kh' } });
  const ps = await prisma.product.findMany({ where: { gameId: game!.id }, orderBy: { sortOrder: 'asc' } });
  for (const p of ps) console.log(`${p.active ? 'ACTIVE ' : 'hidden '} ${p.name.padEnd(46)} $${p.priceUsd.toFixed(2).padStart(7)}  cost $${(p.costUsd ?? 0).toFixed(2).padStart(7)}  ${p.supplierOfferId}`);
}
main().finally(() => prisma.$disconnect());
