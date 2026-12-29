import { PrismaClient } from '@prisma/client';
async function main() {
const p = new PrismaClient();
const rows = await p.product.findMany({ where: { name: { contains: 'Twilight' } }, include: { game: { select: { slug: true } } } });
for (const r of rows) console.log(r.game.slug + ' | ' + r.name + ' | $' + Number(r.priceUsd).toFixed(2) + ' | active=' + r.active + ' | offer=' + (r.supplierOfferId ?? '-') + ' | cost=' + (r.costUsd != null ? Number(r.costUsd).toFixed(2) : '-'));
await p.$disconnect();
}
main();
