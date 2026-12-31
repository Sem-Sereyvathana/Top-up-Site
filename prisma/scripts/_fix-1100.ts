import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const ff = await prisma.game.findUnique({ where: { slug: 'free-fire-kh' } });
  if (!ff) return;
  const p = await prisma.product.findFirst({ where: { gameId: ff.id, supplierOfferId: 'FFKH_1100DM' } });
  if (!p) { console.log('no row'); return; }
  const cost = 8.79, price = 8.98;
  const margin = Math.round(((price - cost) / price) * 10000) / 10000;
  await prisma.product.update({ where: { id: p.id }, data: { priceUsd: price, lockedMarginPct: margin } });
  console.log(`1100 Diamonds -> $${price} | cost $${cost} | locked ${margin}`);
}
main().finally(() => prisma.$disconnect());
