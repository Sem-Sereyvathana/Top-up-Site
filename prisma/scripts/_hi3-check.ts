import { PrismaClient } from '@prisma/client';
async function main() {
const p = new PrismaClient();
const g = await p.game.findUnique({ where: { slug: 'honkai-impact-3rd-kh' } });
console.log('supplierSlug:', g?.supplierSlug);
const pkgs = await p.product.findMany({ where: { gameId: g!.id, active: true }, take: 3, select: { name: true, supplierOfferId: true, costUsd: true } });
console.log(pkgs);
await p.$disconnect();
}
main();
