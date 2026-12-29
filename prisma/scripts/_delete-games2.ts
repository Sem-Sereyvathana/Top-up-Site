import { PrismaClient } from '@prisma/client';

// Per user: permanently delete games we don't/won't sell.
// Verified zero order history on all of them before this script.
const SLUGS = [
  'ea-fc-mobile-kh',
  'call-of-duty-mobile-in',
  'call-of-duty-mobile',
  'magic-chess-go-go-ru',
  'mobile-legends',
  'free-fire',
  'pubg-mobile',
];

async function main() {
  const p = new PrismaClient();
  for (const slug of SLUGS) {
    const g = await p.game.findUnique({ where: { slug }, select: { id: true, name: true } });
    if (!g) { console.log('MISS ' + slug); continue; }
    await p.product.deleteMany({ where: { gameId: g.id } });
    await p.game.delete({ where: { id: g.id } });
    console.log('DELETED ' + slug + ' (' + g.name + ')');
  }
  await p.$disconnect();
}
main();
