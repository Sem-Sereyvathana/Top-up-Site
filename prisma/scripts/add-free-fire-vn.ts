import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "free_fire_vn";
const SLUG = "free-fire-vietnam";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/90a01770-d570-40e8-a8fa-344004d2fc3f.png";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["25_diamonds", "25 Diamonds", 25, 0.1916],
  ["51_diamonds", "51 Diamonds", 51, 0.3880],
  ["weekly_lite", "Weekly Lite", 0, 0.4690],
  ["113_diamonds", "113 Diamonds", 113, 0.7400],
  ["283_diamonds", "283 Diamonds", 283, 1.8500],
  ["weekly_membership", "Weekly Membership", 0, 1.9380],
  ["566_diamonds", "566 Diamonds", 566, 3.7000],
  ["1132_diamonds", "1132 Diamonds", 1132, 7.4000],
  ["monthly_membership", "Monthly Membership", 0, 8.5070],
  ["2830_diamonds", "2830 Diamonds", 2830, 18.5100],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Free Fire (VN)`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Free Fire (VN)",
      description: "Top up Free Fire Diamonds for Vietnam. Enter your Player ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "Diamonds",
      uidLabel: "Player ID",
      supplierSlug: CATEGORY,
      active: true,
    },
    create: {
      slug: SLUG,
      name: "Free Fire (VN)",
      description: "Top up Free Fire Diamonds for Vietnam. Enter your Player ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "Diamonds",
      uidLabel: "Player ID",
      uidExample: "Enter your Player ID",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 114,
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
  console.log(`Applied ${PRODUCTS.length} Free Fire (VN) packages.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
