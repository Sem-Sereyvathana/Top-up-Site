import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const ff = await prisma.game.findUnique({ where: { slug: 'free-fire-kh' } });
  if (!ff) return;
  const rows = await prisma.product.findMany({ where: { gameId: ff.id, OR: [{ name: { contains: 'Level Up' } }, { supplierOfferId: { contains: 'Level_Up' } }] } });
  console.log(`FF-KH Level Up Package rows: ${rows.length}`);
  for (const p of rows) console.log(`  ${p.name.padEnd(36)} active=${p.active} price=$${p.priceUsd} cost=${p.costUsd ?? '-'} offer=${p.supplierOfferId ?? '-'}`);
}
main().finally(() => prisma.$disconnect());
