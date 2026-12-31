// Fixes Zepeto product names to match what their supplier offer actually delivers.
// "X ZEMS / Coins" -> "X ZEMS" (ZEPETO-*Z-* offers) or "X Coins" (*C* offers).
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
for (const line of (require('fs').readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}

async function main() {
  const g = await prisma.game.findFirst({ where: { slug: 'zepeto' } });
  if (!g) { console.log('no zepeto game'); return; }
  const products = await prisma.product.findMany({
    where: { gameId: g.id },
    select: { id: true, name: true, supplierOfferId: true },
  });

  for (const p of products) {
    const offer = p.supplierOfferId ?? '';
    const isZems = /\d+\s*Z(-|_|$)/.test(offer) || /zems/i.test(offer);
    const isCoins = /(-|_)\d+\s*C(-|_|$)/.test(offer) || /coins/i.test(offer);
    const num = offer.match(/(\d+)/)?.[1];
    let newName = p.name;

    if (isZems && !isCoins) {
      newName = `${num} ZEMS`;
    } else if (isCoins && !isZems) {
      newName = `${num} Coins`;
    } else {
      console.log(`SKIP (unclear offer): ${p.name} [${offer}]`);
      continue;
    }

    if (newName !== p.name) {
      console.log(`rename: "${p.name}" -> "${newName}" [${offer}]`);
      if (process.argv.includes('--apply')) {
        await prisma.product.update({ where: { id: p.id }, data: { name: newName } });
      }
    }
  }
  console.log(process.argv.includes('--apply') ? 'applied.' : 'dry-run (add --apply to write).');
}
main().finally(() => prisma.$disconnect());
