import { PrismaClient } from '@prisma/client';
async function main() {
const p = new PrismaClient();
// how is valorant-kh structured? copy as template
const g = await p.game.findUnique({ where: { slug: 'valorant-kh' }, include: { products: { where: { active: true }, orderBy: { sortOrder: 'asc' } } } });
console.log('name:', g?.name, '| supplierSlug:', g?.supplierSlug, '| gameIdFields:', JSON.stringify(g?.uidLabel ?? null), JSON.stringify(g?.zoneLabel ?? null));
console.log('imageUrl:', g?.imageUrl);
console.log('fields:');
for (const k of ['slug','name','description','imageUrl','active','sortOrder','supplierSlug','uidLabel','zoneLabel','minUidLength','maxUidLength','gameIdType'] as const) {
  console.log(' ', k, '=', (g as any)[k]);
}
for (const pkg of g?.products ?? []) {
  console.log(`  $${Number(pkg.priceUsd).toFixed(2)} | cost ${Number(pkg.costUsd).toFixed(2)} | margin ${(Number(pkg.lockedMarginPct)*100).toFixed(0)}% | ${pkg.name} | offer=${pkg.supplierOfferId} | amt=${pkg.amount} | img=${pkg.imageUrl ? 'yes' : 'no'} | sort=${pkg.sortOrder} | badge=${pkg.badge}`);
}
await p.$disconnect();
}
main();
