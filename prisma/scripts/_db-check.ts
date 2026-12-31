import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  // find the OTHER 2180 Diamonds row (any game, or same game but stale name)
  const ps = await prisma.product.findMany({ where: { name: { contains: '2180' } }, include: { game: true } });
  for (const p of ps) console.log(`${p.game.slug.padEnd(24)} ${p.name.padEnd(20)} $${p.priceUsd} active=${p.active} offer=${p.supplierOfferId}`);
}
main().finally(() => prisma.$disconnect());
