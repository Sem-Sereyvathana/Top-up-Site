import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
// Intended cut values from the applied fixpoint run (console output above).
const INTENDED: Array<[string, number, string]> = [
  ['1060 Diamonds', 14.82, 'magic-chess-go-go-kh'],
  ['516 Diamonds', 7.33, 'magic-chess-go-go-kh'],
  ['1346 Diamonds', 18.76, 'magic-chess-go-go-kh'],
  ['3548 Candies', 22.30, 'sausage-man'],
  ['7108 Candies', 45.04, 'sausage-man'],
  ['58 ZEMS', 3.15, 'zepeto'],
  ['205 Diamonds', 1.97, 'free-fire-kh'],
  ['420 Diamonds', 3.93, 'free-fire-kh'],
  ['566 Diamonds', 3.91, 'free-fire-vietnam'],
  ['1132 Diamonds', 7.81, 'free-fire-vietnam'],
  ['2830 Diamonds', 19.52, 'free-fire-vietnam'],
  ['140 Diamonds', 1.09, 'free-fire-indonesia'],
];
async function main() {
  for (const [name, price, slug] of INTENDED) {
    const g = await prisma.game.findUnique({ where: { slug } });
    const p = await prisma.product.findFirst({ where: { gameId: g!.id, name, active: true } });
    if (!p) { console.log(`MISSING ${slug} ${name}`); continue; }
    if (p.priceUsd > 0) { console.log(`OK ${slug} ${name} already $${p.priceUsd}`); continue; }
    const lock = (p.costUsd && p.priceUsd > 0) ? (p.priceUsd - p.costUsd) / p.priceUsd : (p.priceUsd - (p.costUsd ?? 0)) / p.priceUsd;
    const lockFrac = (price - (p.costUsd ?? 0)) / price;
    await prisma.product.update({ where: { id: p.id }, data: { priceUsd: price, lockedMarginPct: Math.round(lockFrac * 10000) / 10000 } });
    console.log(`FIXED ${slug} ${name}: $${p.priceUsd} -> $${price} (lock ${Math.round(lockFrac * 10000) / 10000})`);
  }
  // Also fix lock fraction on the 31 other cut rows (they may have pct-style locks too)
  const pctLocked = await prisma.product.findMany({ where: { lockedMarginPct: { gt: 0.9 } } });
  console.log(`\nrows with lock > 0.9 (pct-style): ${pctLocked.length}`);
  for (const p of pctLocked) {
    if (!p.priceUsd || !p.costUsd) continue;
    const frac = (p.priceUsd - p.costUsd) / p.priceUsd;
    await prisma.product.update({ where: { id: p.id }, data: { lockedMarginPct: Math.round(frac * 10000) / 10000 } });
    console.log(`  ${p.name} $${p.priceUsd} lock ${p.lockedMarginPct} -> ${Math.round(frac * 10000) / 10000}`);
  }
}
main().finally(() => prisma.$disconnect());
