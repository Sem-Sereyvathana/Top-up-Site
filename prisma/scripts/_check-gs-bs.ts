import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  const g = await p.game.findUnique({ where: { slug: 'genshin-impact-global' } });
  if (g) for (const r of await p.product.findMany({ where: { gameId: g.id, active: true }, orderBy: { priceUsd: 'asc' } }))
    console.log('GENSHIN', r.name.padEnd(30), '$' + r.priceUsd);
  const b = await p.game.findUnique({ where: { slug: 'blood-strike' } });
  if (b) for (const r of await p.product.findMany({ where: { gameId: b.id, active: true }, orderBy: { priceUsd: 'asc' }, take: 12 }))
    console.log('BS', r.name.padEnd(20), '$' + r.priceUsd, 'cost', r.costUsd, 'offer', r.supplierOfferId);
}
main().finally(() => p.$disconnect());
