/**
 * Add League of Legends (KH) from the supplied FazerCards catalog.
 * Dry run by default; add --apply to write the game and products.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "lol_kh";
const SLUG = "league-of-legends-kh";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/405e866c-d7b3-41d7-8c43-b77a123dc8bf.jpg";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["575_rp", "575 RP", 575, 4.64],
  ["1380_rp", "1380 RP", 1380, 10.22],
  ["2800_rp", "2800 RP", 2800, 20.44],
  ["4500_rp", "4500 RP", 4500, 32.52],
  ["6500_rp", "6500 RP", 6500, 46.46],
  ["13500_rp", "13500 RP", 13500, 92.92],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: League of Legends (KH)`);
  for (const [id, name, amount, cost] of PRODUCTS) {
    console.log(`${id}: ${name} (${amount} RP), cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  }
  if (!APPLY) {
    console.log("Dry run only. Re-run with --apply to write the catalog.");
    return;
  }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "League of Legends (KH)",
      publisher: "Riot Games",
      description: "Top up RP for League of Legends Cambodia. Enter your Riot ID in Name#TAG format. Your Riot account must be registered in Cambodia.",
      imageUrl: IMAGE,
      currencyName: "RP",
      uidLabel: "Riot ID (Name#TAG)",
      uidExample: "PlayerName#TAG",
      supplierSlug: CATEGORY,
      active: true,
      deliveryMode: "DIRECT",
    },
    create: {
      slug: SLUG,
      name: "League of Legends (KH)",
      publisher: "Riot Games",
      description: "Top up RP for League of Legends Cambodia. Enter your Riot ID in Name#TAG format. Your Riot account must be registered in Cambodia.",
      imageUrl: IMAGE,
      currencyName: "RP",
      uidLabel: "Riot ID (Name#TAG)",
      uidExample: "PlayerName#TAG",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 10,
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
  console.log(`Applied ${PRODUCTS.length} League of Legends (KH) packages.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
