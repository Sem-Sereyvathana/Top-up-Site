import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "honor_of_kings";
const SLUG = "honor-of-kings";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/c7499830-a25b-40e7-9adc-3bb47dcbe0d9.webp";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["16_tokens", "16 Tokens", 16, 0.1700],
  ["double_token_lucky_bag", "Double Token Lucky Bag", 0, 0.3100],
  ["honor_point_value_pack", "Honor Point Value Pack", 0, 0.3100],
  ["standard_purchase_rebate_pack", "Standard Purchase Rebate Pack", 0, 0.3100],
  ["80_tokens", "80 Tokens", 80, 0.8400],
  ["weekly_card", "Weekly Card", 0, 0.9200],
  ["premium_purchase_rebate_pack", "Premium Purchase Rebate Pack", 0, 1.1400],
  ["240_tokens", "240 Tokens", 240, 2.5100],
  ["weekly_card_plus", "Weekly Card Plus", 0, 2.7800],
  ["400_tokens", "400 Tokens", 400, 4.1900],
  ["560_tokens", "560 Tokens", 560, 5.8700],
  ["830_tokens", "830 Tokens", 830, 8.3800],
  ["1245_tokens", "1245 Tokens", 1245, 12.5700],
  ["2508_tokens", "2508 Tokens", 2508, 25.1500],
  ["4180_tokens", "4180 Tokens", 4180, 41.9200],
  ["8360_tokens", "8360 Tokens", 8360, 83.8400],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Honor of Kings`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Honor of Kings",
      description: "Top up Honor of Kings Tokens. Enter your Player ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "Tokens",
      uidLabel: "Player ID",
      supplierSlug: CATEGORY,
      active: true,
    },
    create: {
      slug: SLUG,
      name: "Honor of Kings",
      description: "Top up Honor of Kings Tokens. Enter your Player ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "Tokens",
      uidLabel: "Player ID",
      uidExample: "Enter your Player ID",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 116,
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
  await hideDominatedProducts(game.id);
  console.log(`Applied ${PRODUCTS.length} Honor of Kings packages.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
