import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");

type Change = { game: string; name: string; price?: number; hide?: boolean };
const bonus = (game: string, total: string, original: string, price?: number, hide?: boolean): Change => ({ game, name: original, price, hide });
const changes: Change[] = [
  // Mobile Legends Global
  bonus("mobile-legends-global", "9288", "7740 + 1548 Diamonds", 129.95),
  bonus("mobile-legends-global", "2195", "1860 + 335 Diamonds", 31.95),
  bonus("mobile-legends-global", "706", "625 + 81 Diamonds", 10.25),
  bonus("mobile-legends-global", "172", "156 + 16 Diamonds", 2.50),
  bonus("mobile-legends-global", "56", "51 + 5 Diamonds", 0.86),
  bonus("mobile-legends-global", "112", "102 + 10 Diamonds", 1.70),
  bonus("mobile-legends-global", "1163", "1007 + 156 Diamonds", 15.55),
  bonus("mobile-legends-global", "5532", "4649 + 883 Diamonds", 76.95),
  bonus("mobile-legends-global", "86", "78 + 8 Diamonds", 1.28),
  bonus("mobile-legends-global", "3688", "3099 + 589 Diamonds", 52.95),
  bonus("mobile-legends-global", "570", "504 + 66 Diamonds", undefined, true),
  bonus("mobile-legends-global", "2398", "2015 + 383 Diamonds", undefined, true),
  { game: "mobile-legends-global", name: "Monthly Elite Pack", price: 4.15 },
  bonus("mobile-legends-global", "22", "20 + 2 Diamonds", undefined, true),

  // Honkai Impact 3rd KH
  { game: "honkai-impact-3rd-kh", name: "6600 Crystals", price: 96.95 },
  { game: "honkai-impact-3rd-kh", name: "330 B-Chips", price: 4.85 },
  { game: "honkai-impact-3rd-kh", name: "Monthly-Card", price: 4.85 },
  { game: "honkai-impact-3rd-kh", name: "1320 Crystals", price: 20 },
  { game: "honkai-impact-3rd-kh", name: "1320 B-Chips", price: 20 },
  { game: "honkai-impact-3rd-kh", name: "3300 Crystals", price: 49.45 },
  { game: "honkai-impact-3rd-kh", name: "1980 B-Chips", hide: true },
  { game: "honkai-impact-3rd-kh", name: "3300 B-Chips", hide: true },
  { game: "honkai-impact-3rd-kh", name: "6600 B-Chips", price: 97.40 },
  { game: "honkai-impact-3rd-kh", name: "65 Crystals", price: 1.05 },
  { game: "honkai-impact-3rd-kh", name: "330 Crystals", price: 5.05 },
  { game: "honkai-impact-3rd-kh", name: "660 Crystals", price: 9.40 },
  { game: "honkai-impact-3rd-kh", name: "990 B-Chips", price: 14.70 },
  { game: "honkai-impact-3rd-kh", name: "65 B-Chips", price: 1.05 },

  // Mobile Legends Singapore
  bonus("mobile-legends-singapore", "1084", "940 + 144 Diamonds", 11.67),
  bonus("mobile-legends-singapore", "140", "127 + 13 Diamonds", 2.45, true),
  bonus("mobile-legends-singapore", "1446", "1252 + 194 Diamonds", 24.22, true),
  bonus("mobile-legends-singapore", "2976", "2501 + 475 Diamonds", 49.90),
  bonus("mobile-legends-singapore", "355", "317 + 38 Diamonds", 6.03, true),
  bonus("mobile-legends-singapore", "42", "38 + 4 Diamonds", 0.84, true),
  bonus("mobile-legends-singapore", "429", "383 + 46 Diamonds", 7.48),
  bonus("mobile-legends-singapore", "7502", "6252 + 1250 Diamonds", 115.65, true),
  bonus("mobile-legends-singapore", "716", "633 + 83 Diamonds", 12.47, true),

  // PUBG Mobile Auto
  { game: "pubg-mobile-auto", name: "Weekly Deal Pack 1", price: 0.95 },
  { game: "pubg-mobile-auto", name: "Weekly Deal Pack 2", price: 2.78 },

  // Mobile Legends Philippines
  ...[
    ["10 + 1 Diamonds", 0.24], ["203 + 20 Diamonds", 3.65], ["153 + 15 Diamonds", 2.85],
    ["1007 + 156 Diamonds", 18], ["20 + 2 Diamonds", 0.45], ["51 + 5 Diamonds", 0.99],
    ["5035 + 1007 Diamonds", 89.90], ["102 + 10 Diamonds", 1.90], ["2015 + 383 Diamonds", 35.90],
    ["303 + 33 Diamonds", 5.42], ["504 + 66 Diamonds", 9.10],
  ].map(([name, price]) => ({ game: "mobile-legends-philippines", name: name as string, price: price as number })),

  // Mobile Legends Indonesia
  ...[
    ["367 + 41 Diamonds", 7.05], ["154 + 16 Diamonds", 2.96], ["774 + 101 Diamonds", 14.75],
    ["1708 + 302 Diamonds", 32.71], ["503 + 65 Diamonds", 9.75], ["217 + 23 Diamonds", 4.25],
    ["17 + 2 Diamonds", 0.40], ["4003 + 827 Diamonds", 76.50], ["256 + 40 Diamonds", 5.16],
    ["53 + 6 Diamonds", 1.45], ["77 + 8 Diamonds", 1.00], ["11 + 1 Diamonds", 0.23],
    ["40 + 4 Diamonds", 0.90], ["25 + 3 Diamonds", 0.55],
  ].map(([name, price]) => ({ game: "mobile-legends-indonesia", name: name as string, price: price as number })),

  // Honkai Star Rail
  { game: "honkai-star-rail-global", name: "Express Supply Pass", price: 5.45 },
  { game: "honkai-star-rail-global", name: "60 Oneiric Shard", price: 1.10 },
  bonus("honkai-star-rail-global", "330", "300 + 30 Oneiric Shard", 5.45),
  bonus("honkai-star-rail-global", "1090", "980 + 110 Oneiric Shard", 17.45),
  bonus("honkai-star-rail-global", "2240", "1980 + 260 Oneiric Shard", 34),
  bonus("honkai-star-rail-global", "3880", "3280 + 600 Oneiric Shard", 55),
  bonus("honkai-star-rail-global", "8080", "6480 + 1600 Oneiric Shard", 109.50),

  // 8 Ball Pool
  { game: "8-ball-pool", name: "Golden Spin", price: 0.85 },
  { game: "8-ball-pool", name: "3  Golden Shots", hide: true },

  // Magic Chess
  { game: "magic-chess-go-go-global", name: "Weekly Pass", price: 1.88 },
  { game: "magic-chess-go-go-global", name: "Battle Discount", hide: true },
  { game: "magic-chess-go-go-global", name: "Lukas's Battle", hide: true },

  // Free Fire Level Up Packages
  ...[
    ["Level Up Package - Level 6", 0.35], ["Level Up Package - Level 10", 0.70],
    ["Level Up Package - Level 20", 0.70], ["Level Up Package - Level 25", 0.70],
    ["Level Up Package - Level 15", 0.70], ["Level Up Package - Level 30", 1.00],
  ].map(([name, price]) => ({ game: "free-fire-level-up-pass", name: name as string, price: price as number })),

  // Free Fire Vietnam
  ...[
    ["Weekly Lite", 0.49], ["Weekly Membership", 2.06], ["Monthly Membership", 9.06],
    ["113 Diamonds", 0.78], ["566 Diamonds", 3.95], ["1132 Diamonds", 7.88],
    ["51 Diamonds", 0.42], ["283 Diamonds", 1.97], ["25 Diamonds", 0.21], ["2830 Diamonds", 19.72],
  ].map(([name, price]) => ({ game: "free-fire-vietnam", name: name as string, price: price as number })),

  // Free Fire Taiwan
  ...[
    ["170 Diamonds", 1.69], ["5600 Diamonds", 47], ["Weekly Lite", 1.09], ["Weekly Card", 2],
    ["Booyah Pass", 5.96], ["Monthly Card", 8.05], ["1875 Diamonds", 16.89], ["3800 Diamonds", 32.58],
    ["520 Diamonds", 4.86], ["7650 Diamonds", 67.56], ["9800 Diamonds", 80], ["1060 Diamonds", 8.89],
    ["350 Diamonds", 3.29], ["Level Up Pass", 2.03], ["925 Diamonds", 8.44], ["2180 Diamonds", 18.95],
    ["100 Diamonds", 1],
  ].map(([name, price]) => ({ game: "free-fire-taiwan", name: name as string, price: price as number })),

  // Honor of Kings
  ...[
    ["Double Token Lucky Bag", 0.35], ["Honor Point Value Pack", 0.35], ["Standard Purchase Rebate Pack", 0.35],
    ["Weekly Card", 1.10], ["Premium Purchase Rebate Pack", 1.23], ["Weekly Card Plus", 2.95],
    ["16 Tokens", 0.32], ["80 Tokens", 1], ["240 Tokens", 2.71], ["400 Tokens", 4.47],
    ["560 Tokens", 6.19], ["830 Tokens", 8.96], ["4180 Tokens", 43.65], ["8360 Tokens", 87.88],
    ["1245 Tokens", 13.23], ["2508 Tokens", 26.08],
  ].map(([name, price]) => ({ game: "honor-of-kings", name: name as string, price: price as number })),

  // Zepeto
  ...[
    ["4680 Coins", 1.05], ["10200 Coins", 2.05], ["9700 Coins", null], ["21000 Coins", 3.90],
    ["Premium (1M)", 4.25], ["25200 Coins", null], ["38900 Coins", 6.95], ["40700 Coins", null],
    ["62800 Coins", 11.29], ["110000 Coins", null], ["234000 Coins", 39.50], ["300000 Coins", null],
    ["7 ZEMS", 0.59], ["14 ZEMS", 1.10], ["29 ZEMS", 2.05], ["28 ZEMS", null], ["60 ZEMS", 4.95],
    ["58 ZEMS", null], ["196 ZEMS", 12.95], ["128 ZEMS", null], ["770 ZEMS", 45.20], ["323 ZEMS", null],
    ["1000 ZEMS", null], ["125 ZEMS", 8.19],
  ].map(([name, price]) => ({ game: "zepeto", name: name as string, ...(price === null ? { hide: true } : { price: price as number }) })),

  // Sausage Man
  ...[
    ["61 Candies", 0.85], ["186 Candies", null], ["318 Candies", 2.35], ["686 Candies", 4.34],
    ["2118 Candies", 11.25], ["3548 Candies", 19.01], ["7108 Candies", 38.90], ["1378 Candies", 7.51],
  ].map(([name, price]) => ({ game: "sausage-man", name: name as string, ...(price === null ? { hide: true } : { price: price as number }) })),

  // User requested all Stumble Guys products hidden for now.
  ...["800 Gems", "120 Tokens", "1600 Gems + 75 Tokens", "5000 Gems + 275 Tokens", "1300 Tokens", "250 Gems"]
    .map((name) => ({ game: "stumble-guys", name, hide: true })),
];

async function main() {
  const rows: Array<{ game: string; name: string; id: string; currentPrice: number; currentActive: boolean; targetPrice?: number; hide?: boolean }> = [];
  for (const change of changes) {
    const product = await prisma.product.findFirst({
      where: { game: { slug: change.game }, name: change.name },
      select: { id: true, name: true, priceUsd: true, active: true, game: { select: { slug: true } } },
    });
    if (!product) throw new Error(`Exact product not found: ${change.game} / ${change.name}`);
    rows.push({ game: product.game.slug, name: product.name, id: product.id, currentPrice: product.priceUsd, currentActive: product.active, targetPrice: change.price, hide: change.hide });
  }
  console.log(JSON.stringify({ mode: APPLY ? "APPLY" : "DRY RUN", count: rows.length, rows }, null, 2));
  if (!APPLY) return;
  for (const row of rows) {
    await prisma.product.update({ where: { id: row.id }, data: { ...(row.targetPrice === undefined ? {} : { priceUsd: row.targetPrice }), ...(row.hide ? { active: false } : {}) } });
  }
  console.log(`Applied ${rows.length} manual catalog instructions.`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
