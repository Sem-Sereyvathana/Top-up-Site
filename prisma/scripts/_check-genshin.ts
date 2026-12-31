import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const g = await prisma.game.findUnique({ where: { slug: 'genshin-impact-global' }, select: { id: true, supplierSlug: true } });
  console.log('game supplierSlug:', g?.supplierSlug);
  const rows = await prisma.product.findMany({ where: { gameId: g!.id, active: true }, orderBy: { priceUsd: 'asc' } });
  for (const x of rows)
    console.log(`${x.name.padEnd(42)} price=$${x.priceUsd} cost=${x.costUsd ?? '-'} offer=${x.supplierOfferId ?? '-'} locked=${x.lockedMarginPct ?? '-'}`);
}
main().finally(() => prisma.$disconnect());
