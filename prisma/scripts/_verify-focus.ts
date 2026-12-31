// Verify focus-game state after fixes. Read-only.
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const ff = await prisma.game.findUnique({ where: { slug: 'free-fire-kh' } });
  const ml = await prisma.game.findUnique({ where: { slug: 'mobile-legends-kh' } });
  if (!ff || !ml) return;

  console.log('== FF-KH active products ==');
  for (const p of await prisma.product.findMany({ where: { gameId: ff.id, active: true }, orderBy: { priceUsd: 'asc' } }))
    console.log(`  ${p.name.padEnd(34)} $${p.priceUsd} | cost ${p.costUsd ?? '-'} | offer ${p.supplierOfferId ?? '-'} | locked ${p.lockedMarginPct ?? '-'}`);

  console.log('== MLBB 1220/1049 state ==');
  for (const p of await prisma.product.findMany({ where: { gameId: ml.id, OR: [{ name: { contains: '1220' } }, { name: { contains: '1049' } }] } }))
    console.log(`  ${p.name.padEnd(20)} active=${p.active} offer=${p.supplierOfferId}`);

  console.log('== FF-KH 1100 ==');
  for (const p of await prisma.product.findMany({ where: { gameId: ff.id, name: { contains: '1100' } } }))
    console.log(`  ${p.name} active=${p.active} offer=${p.supplierOfferId} price=$${p.priceUsd} cost=$${p.costUsd}`);
}
main().finally(() => prisma.$disconnect());
