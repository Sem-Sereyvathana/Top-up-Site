import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  for (const slug of ['free-fire-kh', 'mobile-legends-kh', 'honor-of-kings']) {
    const g = await prisma.game.findUnique({ where: { slug }, select: { id: true } });
    if (!g) continue;
    const rows = await prisma.product.findMany({ where: { gameId: g.id, active: false } });
    console.log(`== ${slug} inactive (${rows.length})`);
    for (const p of rows) console.log(`   ${p.name.padEnd(40)} $${p.priceUsd} offer=${p.supplierOfferId ?? '-'}`);
  }
}
main().finally(() => prisma.$disconnect());
