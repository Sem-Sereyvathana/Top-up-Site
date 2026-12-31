// Hide FF-KH '3in 1 VIP' — user decision Dec 31 2026: not needed, can't beat Kiraga's bundle price.
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const ff = await prisma.game.findUnique({ where: { slug: 'free-fire-kh' } });
  if (!ff) return;
  const rows = await prisma.product.findMany({ where: { gameId: ff.id, name: { contains: 'VIP' } } });
  for (const p of rows) console.log(`${p.name.padEnd(30)} active=${p.active} price=$${p.priceUsd} offer=${p.supplierOfferId ?? '-'}`);
  const target = rows.find(p => p.active);
  if (target) {
    console.log(`HIDE ${target.name}`);
    await prisma.product.update({ where: { id: target.id }, data: { active: false } });
  } else console.log('no active VIP row — nothing to hide (already absent)');
}
main().finally(() => prisma.$disconnect());
