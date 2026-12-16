import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "zepeto";
const SLUG = "zepeto";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/3679e4a9-2438-4d4c-9446-c4166ba98fe8.png";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["7_zems", "7 ZEMS", 7, 0.2400],
  ["4680_coins", "4680 Coins", 0, 0.7300],
  ["14_zems", "14 ZEMS", 14, 0.4900],
  ["10200_coins", "10200 Coins", 0, 1.8770],
  ["29_zems", "29 ZEMS", 29, 1.8770],
  ["28_zems", "28 ZEMS", 28, 0.9600],
  ["9700_coins", "9700 Coins", 0, 1.4200],
  ["21000_coins", "21000 Coins", 0, 3.7330],
  ["60_zems", "60 ZEMS", 60, 3.7330],
  ["premium_1m", "Premium (1M)", 0, 3.9580],
  ["58_zems", "58 ZEMS", 58, 1.9200],
  ["25200_coins", "25200 Coins", 0, 3.5500],
  ["38900_coins", "38900 Coins", 0, 6.6500],
  ["125_zems", "125 ZEMS", 125, 7.4870],
  ["40700_coins", "40700 Coins", 0, 5.7200],
  ["128_zems", "128 ZEMS", 128, 3.9600],
  ["62800_coins", "62800 Coins", 0, 10.6180],
  ["196_zems", "196 ZEMS", 196, 11.2300],
  ["110000_coins", "110000 Coins", 0, 15.0300],
  ["323_zems", "323 ZEMS", 323, 10.0100],
  ["234000_coins", "234000 Coins", 0, 37.4540],
  ["770_zems", "770 ZEMS", 770, 41.6060],
  ["300000_coins", "300000 Coins", 0, 40.8600],
  ["1000_zems", "1000 ZEMS", 1000, 30.1100],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Zepeto`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Zepeto",
      description: "Top up ZEMS and Coins in Zepeto. Enter your User ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "ZEMS",
      uidLabel: "User ID",
      supplierSlug: CATEGORY,
      active: true,
    },
    create: {
      slug: SLUG,
      name: "Zepeto",
      description: "Top up ZEMS and Coins in Zepeto. Enter your User ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "ZEMS",
      uidLabel: "User ID",
      uidExample: "Enter your User ID",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 117,
      deliveryMode: "DIRECT",
    },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const [offerId, name, amount, cost] = PRODUCTS[i];
    const data = { name, amount, bonus: 0, priceUsd: r2(cost * MARKUP), costUsd: cost, imageUrl: IMAGE, supplierOfferId: offerId, active: true, sortOrder: i };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId: offerId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }
  const hidden = await hideDominatedProducts(game.id);
  console.log(`Applied ${PRODUCTS.length} Zepeto packages; hid ${hidden} dominated package(s).`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
