import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();
  const APPLY = process.argv.includes('--apply');
  // reactivate stale inactive Twilight Pass rows on the cheaper regionless lanes
  const FIX = [
    { slug: 'mobile-legends-kh', offer: 'MLBB_Twilight', cost: 8.2, price: 8.49 }, // kira $8.50
    { slug: 'mobile-legends-philippines', offer: 'MLBB_PH_Twilight', cost: 8.13, price: 8.58 }, // kira $8.59
  ];
  for (const f of FIX) {
    const game = await p.game.findUnique({ where: { slug: f.slug }, select: { id: true } });
    if (!game) {
      console.log('SKIP no game: ' + f.slug);
      continue;
    }
    const pkg = await p.product.findFirst({ where: { gameId: game.id, name: 'Twilight Pass' } });
    if (!pkg) {
      console.log('SKIP no pkg: ' + f.slug);
      continue;
    }
    const margin = (f.price - f.cost) / f.price;
    console.log(
      `FIX ${f.slug} Twilight Pass | active ${pkg.active} -> true | $${Number(pkg.priceUsd).toFixed(2)} -> $${f.price} | offer ${pkg.supplierOfferId} -> ${f.offer} (cost $${f.cost}) | margin ${(margin * 100).toFixed(1)}%`
    );
    if (APPLY) {
      await p.product.update({
        where: { id: pkg.id },
        data: {
          active: true,
          priceUsd: f.price,
          costUsd: f.cost,
          supplierOfferId: f.offer,
          lockedMarginPct: margin,
        },
      });
    }
  }
  console.log(APPLY ? 'APPLIED' : 'DRY RUN');
  await p.$disconnect();
}
main();
