import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "valorant_ph";
const SLUG = "valorant-ph";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/beaef350-2c25-4b22-9853-f1ecb19dfc06.webp";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["475_vp", "475 VP", 475, 2.90],
  ["1000_vp", "1000 VP", 1000, 5.82],
  ["2050_vp", "2050 VP", 2050, 11.65],
  ["3650_vp", "3650 VP", 3650, 20.39],
  ["5350_vp", "5350 VP", 5350, 29.14],
  ["11000_vp", "11000 VP", 11000, 58.29],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Valorant (PH)`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Valorant (PH)",
      description: "Top up Valorant Points for the Philippines. Enter your Riot ID in Name#TAG format.",
      imageUrl: IMAGE,
      currencyName: "VP",
      uidLabel: "Riot ID (Name#TAG)",
      supplierSlug: CATEGORY,
      active: true,
    },
    create: {
      slug: SLUG,
      name: "Valorant (PH)",
      description: "Top up Valorant Points for the Philippines. Enter your Riot ID in Name#TAG format.",
      imageUrl: IMAGE,
      currencyName: "VP",
      uidLabel: "Riot ID (Name#TAG)",
      uidExample: "PlayerName#TAG",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 111,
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
  console.log(`Applied ${PRODUCTS.length} Valorant (PH) packages.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
