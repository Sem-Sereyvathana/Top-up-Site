/**
 * Add Stumble Guys from the supplied FazerCards catalog.
 * Dry run by default; add --apply to write the game and products.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "stumble_guys";
const SLUG = "stumble-guys";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/f1586cbd-72e8-4247-9cb6-f8dae36720c1.jpg";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["250_gems", "250 Gems", 250, 0.7000],
  ["800_gems", "800 Gems", 800, 1.5200],
  ["120_tokens", "120 Tokens", 120, 2.4790],
  ["1600_gems_75_tokens", "1600 Gems + 75 Tokens", 1600, 2.6000],
  ["5000_gems_275_tokens", "5000 Gems + 275 Tokens", 5000, 6.4600],
  ["1300_tokens", "1300 Tokens", 1300, 20.6860],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Stumble Guys`);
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
      name: "Stumble Guys",
      publisher: "Scopely",
      description: "Top up Gems and Tokens for Stumble Guys. Enter your User ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "Gems / Tokens",
      uidLabel: "User ID",
      uidExample: "Enter your User ID",
      supplierSlug: CATEGORY,
      active: true,
      deliveryMode: "DIRECT",
    },
    create: {
      slug: SLUG,
      name: "Stumble Guys",
      publisher: "Scopely",
      description: "Top up Gems and Tokens for Stumble Guys. Enter your User ID before ordering.",
      imageUrl: IMAGE,
      currencyName: "Gems / Tokens",
      uidLabel: "User ID",
      uidExample: "Enter your User ID",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 12,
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
  console.log(`Applied ${PRODUCTS.length} Stumble Guys packages.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
