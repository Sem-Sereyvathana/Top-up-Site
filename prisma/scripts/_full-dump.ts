import { PrismaClient } from '@prisma/client';
async function main() {
const p = new PrismaClient();
const rows = await p.product.findMany({
  where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } },
  include: { game: { select: { slug: true } } },
  orderBy: [{ game: { slug: 'asc' } }, { name: 'asc' }],
});
for (const r of rows) {
  console.log([r.game.slug, r.name, Number(r.priceUsd).toFixed(2), r.costUsd != null ? Number(r.costUsd).toFixed(2) : '-', r.supplierOfferId].join(' | '));
}
await p.$disconnect();
}
main();
