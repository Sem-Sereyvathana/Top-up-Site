import { PrismaClient } from '@prisma/client';

// 1. Add FR-branded alias packages to MLBB-KH — the 55/165/275(=250 combo)/565
//    packs double as the First Top-Up on Bay2Game; the FR bonus is granted
//    in-game automatically. Names carry "First Top-Up Bonus" so
//    isFirstTopUpProduct() (name-based) flags them: 1-per-account limit,
//    confirm dialog, "50 + 50" label all engage.
// 2. Hide FF-KH Weekly x2/x4 + Weekly Lite x4 (redundant with stacking;
//    the x4 pair is also a mislabeled "Less is More" bundle).
const FR_ALIASES = [
  { name: '50 + 50 Diamond (First Top-Up Bonus)', offer: 'MLBB_55', cost: 0.8, price: 0.84, amount: 50 },
  { name: '150 + 150 Diamond (First Top-Up Bonus)', offer: 'MLBB_165', cost: 2.38, price: 2.48, amount: 150 },
  { name: '250 + 250 Diamond (First Top-Up Bonus)', offer: 'MLBB_PH_275', cost: 4.01, price: 4.08, amount: 250 },
  { name: '500 + 500 Diamond (First Top-Up Bonus)', offer: 'MLBB_565', cost: 7.86, price: 8.28, amount: 500 },
];
const HIDE_FF = ['Weekly x2', 'Weekly x4', 'Weekly Lite x4'];

async function main() {
  const p = new PrismaClient();
  const APPLY = process.argv.includes('--apply');
  const ml = await p.game.findUnique({ where: { slug: 'mobile-legends-kh' }, select: { id: true } });
  const ff = await p.game.findUnique({ where: { slug: 'free-fire-kh' }, select: { id: true } });

  for (const a of FR_ALIASES) {
    const dup = await p.product.findFirst({ where: { gameId: ml!.id, name: a.name } });
    if (dup) { console.log('EXISTS ' + a.name); continue; }
    const margin = (a.price - a.cost) / a.price;
    console.log(`FR-ADD ${a.name} | $${a.price.toFixed(2)} | cost $${a.cost.toFixed(2)} | m=${(margin * 100).toFixed(1)}% | ${a.offer}`);
    if (APPLY) {
      await p.product.create({
        data: {
          gameId: ml!.id, name: a.name, amount: a.amount, bonus: a.amount,
          priceUsd: a.price, costUsd: a.cost, lockedMarginPct: margin,
          supplierOfferId: a.offer, active: true, sortOrder: 600,
        },
      });
    }
  }

  for (const name of HIDE_FF) {
    const pkg = await p.product.findFirst({
      where: { gameId: ff!.id, name, active: true },
      include: { _count: { select: { orders: true, orderItems: true } } },
    });
    if (!pkg) { console.log('HIDE MISS ' + name); continue; }
    if (pkg._count.orders + pkg._count.orderItems > 0) { console.log('HIDE SKIP (history) ' + name); continue; }
    console.log(`HIDE ${name} (was $${Number(pkg.priceUsd).toFixed(2)})`);
    if (APPLY) await p.product.update({ where: { id: pkg.id }, data: { active: false } });
  }
  console.log(APPLY ? 'APPLIED' : 'DRY RUN (add --apply)');
  await p.$disconnect();
}
main();
