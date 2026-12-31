import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  const rows = await p.product.findMany({ where: { name: { contains: '1100' }, game: { slug: 'free-fire-kh' } } });
  for (const r of rows) console.log(r.name, 'price=', Number(r.priceUsd).toFixed(4), 'cost=', Number(r.costUsd).toFixed(4), 'locked=', r.lockedMarginPct);
}
main().finally(() => p.$disconnect());
