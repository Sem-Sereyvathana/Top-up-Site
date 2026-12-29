import { PrismaClient } from '@prisma/client';
async function main() {
const p = new PrismaClient();
const pkgs = await p.product.findMany({
  where: {
    active: true,
    OR: [
      { name: { contains: 'Pass' } }, { name: { contains: 'Weekly' } },
      { name: { contains: 'Monthly' } }, { name: { contains: 'Membership' } },
      { name: { contains: 'Bundle' } }, { name: { contains: 'Twilight' } },
      { name: { contains: 'Elite' } }, { name: { contains: 'Lite' } },
      { name: { contains: 'Deal' } }, { name: { contains: 'Card' } },
    ],
  },
  include: { game: { select: { slug: true } } },
  orderBy: [{ game: { slug: 'asc' } }, { name: 'asc' }],
});
for (const g of pkgs) {
  console.log(
    g.game.slug + ' | ' + g.name +
    ' | $' + Number(g.priceUsd).toFixed(2) +
    ' | offer=' + (g.supplierOfferId ?? '-') +
    ' | cost=' + (g.costUsd != null ? Number(g.costUsd).toFixed(2) : '-') +
    ' | margin=' + (g.lockedMarginPct != null ? (Number(g.lockedMarginPct) * 100).toFixed(0) + '%' : '-') +
    ' | hidden=' + g.isHidden
  );
}
await p.$disconnect();
}
main();
