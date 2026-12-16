/**
 * Add Wild Rift (KH) from the supplied FazerCards catalog.
 * Dry run by default; add --apply to write the game and products.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "wild_rift_kh";
const SLUG = "wild-rift-kh";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/59900c1d-77e0-4550-b010-8aca5185c7dd.webp";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["425_wild_cores", "425 Wild Cores", 425, 4.6400],
  ["1000_wild_cores", "1000 Wild Cores", 1000, 10.2200],
  ["1850_wild_cores", "1850 Wild Cores", 1850, 18.5800],
  ["3275_wild_cores", "3275 Wild Cores", 3275, 32.5200],
  ["4800_wild_cores", "4800 Wild Cores", 4800, 46.4600],
  ["10000_wild_cores", "10000 Wild Cores", 10000, 92.9200],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Wild Rift (KH)`);
  for (const [id, name, amount, cost] of PRODUCTS) {
    console.log(`${id}: ${name} (${amount}), cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  }
  if (!APPLY) {
    console.log("Dry run only. Re-run with --apply to write the catalog.");
    return;
  }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Wild Rift (KH)",
      publisher: "Riot Games",
      description: "Top up Wild Cores for League of Legends: Wild Rift Cambodia. Enter your Riot ID in Name#TAG format. Your Riot account must be registered in Cambodia.",
      imageUrl: IMAGE,
      currencyName: "Wild Cores",
      uidLabel: "Riot ID (Name#TAG)",
      uidExample: "PlayerName#TAG",
      supplierSlug: CATEGORY,
      active: true,
      deliveryMode: "DIRECT",
    },
    create: {
      slug: SLUG,
      name: "Wild Rift (KH)",
      publisher: "Riot Games",
      description: "Top up Wild Cores for League of Legends: Wild Rift Cambodia. Enter your Riot ID in Name#TAG format. Your Riot account must be registered in Cambodia.",
      imageUrl: IMAGE,
      currencyName: "Wild Cores",
      uidLabel: "Riot ID (Name#TAG)",
      uidExample: "PlayerName#TAG",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 11,
      deliveryMode: "DIRECT",
    },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const [supplierOfferId, name, amount, cost] = PRODUCTS[i];
    const data = {
      name,
      amount,
      bonus: 0,
      priceUsd: r2(cost * MARKUP),
      costUsd: cost,
      imageUrl: IMAGE,
      supplierOfferId,
      active: true,
      sortOrder: i,
    };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }
  console.log(`Applied ${PRODUCTS.length} Wild Rift (KH) packages.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
