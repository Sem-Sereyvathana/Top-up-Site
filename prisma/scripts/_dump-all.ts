import { PrismaClient } from '@prisma/client';
import { writeFileSync } from 'node:fs';
const prisma = new PrismaClient();
async function main() {
  const games = await prisma.game.findMany({ where: { active: true }, orderBy: { slug: 'asc' } });
  const out: any = {};
  for (const g of games) {
    const ps = await prisma.product.findMany({ where: { gameId: g.id }, orderBy: { sortOrder: 'asc' } });
    out[g.slug] = {
      name: g.name,
      products: ps.map(p => ({ id: p.id, name: p.name, active: p.active, priceUsd: p.priceUsd,
        costUsd: p.costUsd, lockedMarginPct: p.lockedMarginPct, amount: p.amount, bonus: p.bonus,
        supplierOfferId: p.supplierOfferId, imageUrl: p.imageUrl, badge: p.badge })),
    };
  }
  writeFileSync('data/catalog-inventory.json', JSON.stringify(out, null, 1));
  let tot = 0;
  for (const slug of Object.keys(out)) {
    const ps = out[slug].products;
    const act = ps.filter((p: any) => p.active).length;
    tot += act;
    console.log(`${slug.padEnd(28)} ${act}/${ps.length} active`);
  }
  console.log('TOTAL active:', tot);
}
main().finally(() => prisma.$disconnect());
