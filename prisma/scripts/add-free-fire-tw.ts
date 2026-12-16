import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "free_fire_tw";
const SLUG = "free-fire-taiwan";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/b827b32b-6d74-4948-bab8-3b93933c4581.png";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["100_diamonds", "100 Diamonds", 100, 0.8980],
  ["weekly_lite", "Weekly Lite", 0, 0.9690],
  ["170_diamonds", "170 Diamonds", 170, 1.4990],
  ["level_up_pass", "Level Up Pass", 0, 1.8050],
  ["weekly_card", "Weekly Card", 0, 1.8050],
  ["350_diamonds", "350 Diamonds", 350, 3.0090],
  ["520_diamonds", "520 Diamonds", 520, 4.3660],
  ["booyah_pass", "Booyah Pass", 0, 5.4160],
  ["925_diamonds", "925 Diamonds", 925, 7.5280],
  ["monthly_card", "Monthly Card", 0, 7.7420],
  ["1060_diamonds", "1060 Diamonds", 1060, 8.5780],
  ["1875_diamonds", "1875 Diamonds", 1875, 15.0350],
  ["2180_diamonds", "2180 Diamonds", 2180, 17.4520],
  ["3800_diamonds", "3800 Diamonds", 3800, 30.0900],
  ["5600_diamonds", "5600 Diamonds", 5600, 44.3700],
  ["7650_diamonds", "7650 Diamonds", 7650, 60.1600],
  ["9800_diamonds", "9800 Diamonds", 9800, 75.2050],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Free Fire (TW)`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Free Fire (TW)",
      description: "Top up Free Fire Diamonds for Taiwan. Enter your Player ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "Diamonds",
      uidLabel: "Player ID",
      supplierSlug: CATEGORY,
      active: true,
    },
    create: {
      slug: SLUG,
      name: "Free Fire (TW)",
      description: "Top up Free Fire Diamonds for Taiwan. Enter your Player ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "Diamonds",
      uidLabel: "Player ID",
      uidExample: "Enter your Player ID",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 115,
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
  console.log(`Applied ${PRODUCTS.length} Free Fire (TW) packages.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
