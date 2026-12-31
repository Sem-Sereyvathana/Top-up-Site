import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
const prisma = new PrismaClient();
for (const line of (require('fs').readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}
async function main() {
  // in-flight telegram orders that would be affected by a supplierSlug switch
  const flights = await prisma.order.findMany({
    where: { game: { slug: { in: ['telegram-stars', 'telegram-premium'] } }, status: 'PROCESSING' },
    select: { orderNumber: true, status: true, supplierOrderNumber: true, createdAt: true },
    take: 10,
  });
  console.log(`in-flight telegram orders: ${flights.length}`);
  for (const o of flights) console.log(`  ${o.orderNumber} | ${o.supplierOrderNumber?.slice(0, 40) ?? '-'} | ${o.createdAt.toISOString()}`);

  // Current telegram products + games
  const allGames = await prisma.game.findMany({
    select: { id: true, slug: true, name: true, supplierSlug: true, currencyName: true }
  });
  const tg = allGames.filter(g => /telegram/i.test(g.slug));

  console.log(`\n=== Telegram Games (${tg.length} found) ===`);
  for (const g of tg) {
    const products = await prisma.product.findMany({
      where: { gameId: g.id, active: true },
      select: { id: true, name: true, supplierOfferId: true, priceUsd: true }
    });
    console.log(`\n[${g.slug}] ${g.name}`);
    console.log(`  supplierSlug: ${g.supplierSlug}`);
    console.log(`  currencyName: ${g.currencyName}`);
    console.log(`  Products: ${products.length}`);
    for (const p of products.slice(0, 6)) {
      console.log(`    - ${p.name} | ${p.supplierOfferId} | $${p.priceUsd}`);
    }
    if (products.length > 6) console.log(`    ... and ${products.length - 6} more`);
  }

  // Check B2G telegram data
  console.log(`\n=== B2G Telegram Lane ===`);
  try {
    const b2gData = JSON.parse(fs.readFileSync('data/b2g-costs-latest.json', 'utf8'));
    if (b2gData.telegram) {
      const tgProducts = b2gData.telegram;
      console.log(`B2G telegram has ${tgProducts.length} products:`);
      for (const p of tgProducts.slice(0, 10)) {
        console.log(`  - ${p.name} | code: ${p.code} | price: $${p.price}`);
      }
      if (tgProducts.length > 10) console.log(`  ... and ${tgProducts.length - 10} more`);
    } else {
      console.log('No telegram data in b2g-costs-latest.json');
    }
  } catch (e) {
    console.log(`Error reading B2G data: ${e.message}`);
  }
}
main().finally(() => prisma.$disconnect());
