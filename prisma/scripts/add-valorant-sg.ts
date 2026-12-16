import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "valorant_sg";
const SLUG = "valorant-sg";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/6e6e80db-6587-4954-abeb-e29a1127a479.webp";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["475_vp", "475 VP", 475, 5.03],
  ["1000_vp", "1000 VP", 1000, 10.07],
  ["2050_vp", "2050 VP", 2050, 19.44],
  ["3650_vp", "3650 VP", 3650, 33.84],
  ["5350_vp", "5350 VP", 5350, 48.26],
  ["11000_vp", "11000 VP", 11000, 97.24],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Valorant (SG)`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Valorant (SG)",
      description: "Top up Valorant Points for Singapore. Enter your Riot ID in Name#TAG format.",
      imageUrl: IMAGE,
      currencyName: "VP",
      uidLabel: "Riot ID (Name#TAG)",
      supplierSlug: CATEGORY,
      active: true,
    },
    create: {
      slug: SLUG,
      name: "Valorant (SG)",
      description: "Top up Valorant Points for Singapore. Enter your Riot ID in Name#TAG format.",
      imageUrl: IMAGE,
      currencyName: "VP",
      uidLabel: "Riot ID (Name#TAG)",
      uidExample: "PlayerName#TAG",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 113,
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
  console.log(`Applied ${PRODUCTS.length} Valorant (SG) packages.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
