import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "mobile_legends_singapore";
const SLUG = "mobile-legends-singapore";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/9efc29a9-94e1-4983-9435-fadbba0553b6.webp";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["5_diamonds", "5 Diamonds", 5, 0, 0.09],
  ["13_1_diamonds", "13 + 1 Diamonds", 13, 1, 0.23],
  ["38_4_diamonds", "38 + 4 Diamonds", 38, 4, 0.68],
  ["weekly_elite_pack", "Weekly Elite Pack", 0, 0, 0.90],
  ["50_5_diamonds_first_top_up_bonus", "50 + 5 Diamonds (First Top-Up Bonus)", 50, 5, 0.90],
  ["64_6_diamonds", "64 + 6 Diamonds", 64, 6, 1.14],
  ["weekly_pass", "Weekly Pass", 0, 0, 1.95],
  ["127_13_diamonds", "127 + 13 Diamonds", 127, 13, 2.27],
  ["150_15_diamonds_first_top_up_bonus", "150 + 15 Diamonds (First Top-Up Bonus)", 150, 15, 2.66],
  ["monthly_elite_pack", "Monthly Elite Pack", 0, 0, 4.42],
  ["254_30_diamonds", "254 + 30 Diamonds", 254, 30, 4.55],
  ["250_25_diamonds_first_top_up_bonus", "250 + 25 Diamonds (First Top-Up Bonus)", 250, 25, 4.42],
  ["317_38_diamonds", "317 + 38 Diamonds", 317, 38, 5.70],
  ["383_46_diamonds", "383 + 46 Diamonds", 383, 46, 6.83],
  ["500_65_diamonds_first_top_up_bonus", "500 + 65 Diamonds (First Top-Up Bonus)", 500, 65, 9.00],
  ["633_83_diamonds", "633 + 83 Diamonds", 633, 83, 11.39],
  ["940_144_diamonds", "940 + 144 Diamonds", 940, 144, 17.39],
  ["1252_194_diamonds", "1252 + 194 Diamonds", 1252, 194, 22.71],
  ["2501_475_diamonds", "2501 + 475 Diamonds", 2501, 475, 45.55],
  ["6252_1250_diamonds", "6252 + 1250 Diamonds", 6252, 1250, 112.87],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Mobile Legends (Singapore)`);
  for (const [id, name, , , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: { name: "Mobile Legends (Singapore)", description: "Top up Mobile Legends Diamonds for Singapore. Enter your Player ID and Zone ID.", imageUrl: IMAGE, currencyName: "Diamonds", uidLabel: "Player ID (Zone ID)", supplierSlug: CATEGORY, active: true },
    create: { slug: SLUG, name: "Mobile Legends (Singapore)", description: "Top up Mobile Legends Diamonds for Singapore. Enter your Player ID and Zone ID.", imageUrl: IMAGE, currencyName: "Diamonds", uidLabel: "Player ID (Zone ID)", uidExample: "Player ID", supplierSlug: CATEGORY, active: true, featured: false, sortOrder: 118, deliveryMode: "DIRECT" },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const [supplierOfferId, name, amount, bonus, cost] = PRODUCTS[i];
    const data = { name, amount, bonus, priceUsd: r2(cost * MARKUP), costUsd: cost, imageUrl: IMAGE, supplierOfferId, active: true, sortOrder: i };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }
  const hidden = await hideDominatedProducts(game.id);
  console.log(`Applied ${PRODUCTS.length} packages; hid ${hidden} dominated ordinary package(s).`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
