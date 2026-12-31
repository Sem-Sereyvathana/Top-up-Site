import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  const rows = await p.product.findMany({ where: { imageUrl: { contains: 'cdn.sharustore.com' } }, select: { name: true, imageUrl: true }, take: 5 });
  console.log('products with cdn.sharustore images:', rows.length);
  for (const r of rows) console.log(' ', r.name, '|', r.imageUrl?.slice(0, 70));
  const games = await p.game.findMany({ where: { imageUrl: { contains: 'cdn.sharustore.com' } }, select: { name: true, imageUrl: true }, take: 5 });
  console.log('games with cdn.sharustore images:', games.length);
  for (const g of games) console.log(' ', g.name, '|', g.imageUrl?.slice(0, 70));
}
main().finally(() => p.$disconnect());
