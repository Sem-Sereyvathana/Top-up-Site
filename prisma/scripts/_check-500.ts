import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const rows = await prisma.product.findMany({
    where: {
      OR: [
        { name: { contains: '500' }, game: { slug: 'mobile-legends-kh' } },
        { name: { contains: 'Weekly Card' }, game: { slug: 'honor-of-kings' } },
      ],
    },
    include: { game: { select: { slug: true } } },
  });
  for (const p of rows)
    console.log(`${p.game.slug.padEnd(16)} ${p.name.padEnd(40)} price=$${p.priceUsd} cost=${p.costUsd ?? '-'} offer=${p.supplierOfferId ?? '-'} active=${p.active}`);
}
main().finally(() => prisma.$disconnect());
