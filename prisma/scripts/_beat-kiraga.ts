// Beat-Kiraga apply: Genshin (fresh Fazer costs from user JSON, 2026-12-30) + PUBGM UC.
// Sets priceUsd = kiraga - 0.01, costUsd = fresh cost, lockedMarginPct = (price-cost)/price (FRACTION).
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// [offerId, kiragaPrice, freshFazerCost(null = keep)]
const GENSHIN: Array<[string, number, number | null]> = [
  ['60_genesis_crystals',          1.10, 0.98],
  ['300_30_genesis_crystals',      5.50, 4.89],
  ['980_110_genesis_crystals',    17.00, 14.65],
  ['1980_260_genesis_crystals',   34.50, 29.30],
  ['3280_600_genesis_crystals',   55.90, 48.83],
  ['6480_1600_genesis_crystals', 110.00, 97.66],
  ['blessing_of_the_welkin_moon',  5.50, 4.89],
];

// [offerId, kiragaPrice, b2gCost (from live dashboard screenshot 2026-12-30)]
const PUBGM: Array<[string, number, number]> = [
  ['PUBGM_660',   9.40,  9.01],
  ['PUBGM_1800', 23.05, 22.51],
  ['PUBGM_3850', 47.00, 45.03],
];

async function apply(gameSlug: string, rows: Array<[string, number, number | null]>) {
  const game = await prisma.game.findUnique({ where: { slug: gameSlug }, select: { id: true } });
  if (!game) { console.log('GAME NOT FOUND', gameSlug); return; }
  for (const [offer, kira, cost] of rows) {
    const p = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId: offer, active: true } });
    if (!p) { console.log(`SKIP ${gameSlug} ${offer}: no active row`); continue; }
    const price = r2(kira - 0.01);
    const effCost = cost ?? Number(p.costUsd);
    const margin = Math.round(((price - effCost) / price) * 10000) / 10000; // fraction!
    console.log(`${gameSlug} ${p.name.padEnd(36)} $${p.priceUsd} -> $${price} | cost $${effCost} | margin ${(margin * 100).toFixed(1)}%`);
    await prisma.product.update({
      where: { id: p.id },
      data: { priceUsd: price, lockedMarginPct: margin, ...(cost != null ? { costUsd: cost } : {}) },
    });
  }
}

async function main() {
  await apply('genshin-impact-global', GENSHIN);
  await apply('pubg-mobile-auto', PUBGM);
  console.log('done');
}
main().finally(() => prisma.$disconnect());
