// Create two new FF-related games (approved 2026-12-31):
//   1. free-fire-level-up-pass — Level Up Pass products (own page like Kiraga's
//      /games/freefire_my_leveluppass), featured, B2G fulfillment.
//   2. free-fire-bonus-kh — the freefire_bonus lane (50% first-recharge bonus
//      packs), featured, B2G fulfillment, FR confirm via name.
// Prices = Kiraga - 0.01, cheapest lane, margins locked as fractions.
// --apply to write.
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// images: FF-KH lane image from B2G (camrapidsecure) for bonus; reuse FF-KH's
// existing storefront image for level-up (share brand art)
const FF_KH_IMG = "https://cdn.camrapidsecure.com/uploaded/img_6abd83e4e90f2_c90d4437.webp";
const BONUS_IMG = "https://cdn.camrapidsecure.com/uploaded/img_6ac8638c8f63d_9075532f.webp";

// [name, amount, supplierOfferId, cost, kiragaPrice]
const LEVEL_UP = [
  ['Level 6',  6,  'FREEFIRE_SGMY_Level_Up_Package___Level_6',  0.28, 0.35],
  ['Level 10', 10, 'FREEFIRE_SGMY_Level_Up_Package___Level_10', 0.60, 0.70],
  ['Level 15', 15, 'FREEFIRE_SGMY_Level_Up_Package___Level_15', 0.60, 0.70],
  ['Level 20', 20, 'FREEFIRE_SGMY_Level_Up_Package___Level_20', 0.60, 0.70],
  ['Level 25', 25, 'FREEFIRE_SGMY_Level_Up_Package___Level_25', 0.60, 0.70],
  ['Level 30', 30, 'FREEFIRE_SGMY_Level_Up_Package___Level_30', 0.89, 1.05],
] as const;

const BONUS = [
  ['150 Diamonds (First Top-Up Bonus)',   150,  'FFSG_150_BONUS',  0.88, 1.29],
  ['465 Diamonds (First Top-Up Bonus)',   465,  'FFSG_465_BONUS',  2.82, 2.95],
  ['780 Diamonds (First Top-Up Bonus)',   780,  'FFSG_780_BONUS',  5.08, 5.25],
  ['1590 Diamonds (First Top-Up Bonus)',  1590, 'FFSG_1590_BONUS', 9.95, 10.65],
  ['3270 Diamonds (First Top-Up Bonus)',  3270, 'FFSG_3270_BONUS', 19.49, 19.98],
  ['8400 Diamonds (First Top-Up Bonus)',  8400, 'FFSG_8400_BONUS', 46.79, 49.50],
] as const;

async function createGame(slug: string, name: string, description: string, imageUrl: string, currencyName: string, supplierSlug: string, sortOrder: number) {
  const game = await prisma.game.upsert({
    where: { slug },
    update: {
      name, description, imageUrl, currencyName,
      uidLabel: 'Player ID', uidExample: 'Enter your Player ID',
      supplierSlug, active: true, featured: true,
    },
    create: {
      slug, name, description, imageUrl, currencyName,
      uidLabel: 'Player ID', uidExample: 'Enter your Player ID',
      supplierSlug, active: true, featured: true,
      sortOrder, deliveryMode: 'DIRECT',
    },
  });
  return game;
}

async function upsertProducts(gameId: string, gameIdImage: string, rows: ReadonlyArray<readonly [string, number, string, number, number]>, frNames: boolean) {
  for (let i = 0; i < rows.length; i++) {
    const [name, amount, offer, cost, kira] = rows[i];
    const price = r2(kira - 0.01);
    const margin = Math.round(((price - cost) / price) * 10000) / 10000;
    const data = {
      name, amount, bonus: 0, priceUsd: price, costUsd: cost, lockedMarginPct: margin,
      imageUrl: gameIdImage, supplierOfferId: offer, active: true, sortOrder: i,
    };
    const existing = await prisma.product.findFirst({ where: { gameId, supplierOfferId: offer } });
    if (existing) {
      await prisma.product.update({ where: { id: existing.id }, data });
      console.log(`UPD  ${name.padEnd(36)} $${price} | cost $${cost} | margin ${(margin * 100).toFixed(1)}%${frNames ? ' | FR' : ''}`);
    } else {
      await prisma.product.create({ data: { ...data, gameId } as any });
      console.log(`ADD  ${name.padEnd(36)} $${price} | cost $${cost} | margin ${(margin * 100).toFixed(1)}%${frNames ? ' | FR' : ''}`);
    }
  }
}

async function main() {
  const apply = process.argv.includes('--apply');
  console.log(apply ? 'APPLY' : 'DRY RUN');

  if (!apply) {
    for (const [name, , , cost, kira] of LEVEL_UP) console.log(`LUP ${name.padEnd(10)} sell $${r2(kira - 0.01)} cost $${cost} margin ${(((kira - 0.01 - cost) / (kira - 0.01)) * 100).toFixed(1)}%`);
    for (const [name, , , cost, kira] of BONUS) console.log(`BN  ${name.padEnd(40)} sell $${r2(kira - 0.01)} cost $${cost} margin ${(((kira - 0.01 - cost) / (kira - 0.01)) * 100).toFixed(1)}%`);
    console.log('dry run only; --apply to write');
    return;
  }

  // 1. Level Up Pass
  const lup = await createGame(
    'free-fire-level-up-pass',
    'Free Fire Level Up Pass',
    'Level up faster with Free Fire Level Up Pass packages. Enter your Player ID before ordering.',
    FF_KH_IMG, 'Level Pass', 'freefire_sgmy', 101,
  );
  console.log('game ready:', lup.slug);
  await upsertProducts(lup.id, FF_KH_IMG, LEVEL_UP, false);

  // 2. FF Bonus (KH) — FR products
  const bonus = await createGame(
    'free-fire-bonus-kh',
    'Free Fire Bonus (KH)',
    '50% First-Recharge Bonus diamonds for Free Fire KH/SG — one purchase per account. Enter your Player ID before ordering.',
    BONUS_IMG, 'Diamonds', 'freefire_bonus', 102,
  );
  console.log('game ready:', bonus.slug);
  await upsertProducts(bonus.id, BONUS_IMG, BONUS, true);

  console.log('done');
}
main().finally(() => prisma.$disconnect());
