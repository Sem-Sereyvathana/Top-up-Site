import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "sausage_man";
const SLUG = "sausage-man";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/a255fbf4-2b9c-42b8-b808-0fc7981250b6.png";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["61_candies", "61 Candies", 61, 0.3670],
  ["186_candies", "186 Candies", 186, 1.1020],
  ["318_candies", "318 Candies", 318, 1.8460],
  ["686_candies", "686 Candies", 686, 3.6820],
  ["1378_candies", "1378 Candies", 1378, 6.9970],
  ["2118_candies", "2118 Candies", 2118, 10.6790],
  ["3548_candies", "3548 Candies", 3548, 18.4110],
  ["7108_candies", "7108 Candies", 7108, 36.8320],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Sausage Man`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: { name: "Sausage Man", description: "Top up Sausage Man Candies. Enter your Character ID before ordering.", imageUrl: IMAGE, currencyName: "Candies", uidLabel: "Character ID", supplierSlug: CATEGORY, active: true },
    create: { slug: SLUG, name: "Sausage Man", description: "Top up Sausage Man Candies. Enter your Character ID before ordering.", imageUrl: IMAGE, currencyName: "Candies", uidLabel: "Character ID", uidExample: "Enter your Character ID", supplierSlug: CATEGORY, active: true, featured: false, sortOrder: 122, deliveryMode: "DIRECT" },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const [supplierOfferId, name, amount, cost] = PRODUCTS[i];
    const data = { name, amount, bonus: 0, priceUsd: r2(cost * MARKUP), costUsd: cost, imageUrl: IMAGE, supplierOfferId, active: true, sortOrder: i };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }
  const hidden = await hideDominatedProducts(game.id);
  console.log(`Applied ${PRODUCTS.length} packages; hid ${hidden} dominated package(s).`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
