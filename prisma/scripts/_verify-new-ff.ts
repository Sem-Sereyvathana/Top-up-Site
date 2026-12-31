import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  for (const slug of ['free-fire-level-up-pass', 'free-fire-bonus-kh']) {
    const g = await p.game.findUnique({ where: { slug }, include: { products: { orderBy: { sortOrder: 'asc' } } } });
    if (!g) { console.log('MISSING', slug); continue; }
    console.log('==', g.slug, '| featured:', g.featured, '| supplierSlug:', g.supplierSlug, '| products:', g.products.length);
    for (const r of g.products) console.log('   ', r.name.padEnd(38), '$' + r.priceUsd, r.active ? 'active' : 'HIDDEN');
  }
}
main().finally(() => p.$disconnect());
