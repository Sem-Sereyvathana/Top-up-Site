import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "valorant_kh";
const SLUG = "valorant-kh";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/a16c834d-583e-4226-9caf-c493dc2000f8.webp";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["475_vp", "475 VP", 475, 4.64],
  ["1000_vp", "1000 VP", 1000, 9.29],
  ["2050_vp", "2050 VP", 2050, 18.58],
  ["3650_vp", "3650 VP", 3650, 32.52],
  ["5350_vp", "5350 VP", 5350, 46.46],
  ["11000_vp", "11000 VP", 11000, 92.92],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Valorant (KH)`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Valorant (KH)",
      description: "Top up Valorant Points for Cambodia. Enter your Riot ID in Name#TAG format.",
      imageUrl: IMAGE,
      currencyName: "VP",
      uidLabel: "Riot ID (Name#TAG)",
      supplierSlug: CATEGORY,
      active: true,
    },
    create: {
      slug: SLUG,
      name: "Valorant (KH)",
      description: "Top up Valorant Points for Cambodia. Enter your Riot ID in Name#TAG format.",
      imageUrl: IMAGE,
      currencyName: "VP",
      uidLabel: "Riot ID (Name#TAG)",
      uidExample: "PlayerName#TAG",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 110,
      deliveryMode: "DIRECT",
    },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const [offerId, name, amount, cost] = PRODUCTS[i];
    const data = {
      name,
      amount,
      bonus: 0,
      priceUsd: r2(cost * MARKUP),
      costUsd: cost,
      imageUrl: IMAGE,
      supplierOfferId: offerId,
      active: true,
      sortOrder: i,
    };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId: offerId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }
  await hideDominatedProducts(game.id);
  console.log(`Applied ${PRODUCTS.length} Valorant (KH) packages.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
