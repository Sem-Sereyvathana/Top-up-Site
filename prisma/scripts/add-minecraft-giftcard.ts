/**
 * Add Minecraft Giftcard (Minecoins) from the supplied FazerCards catalog.
 * Dry run by default; add --apply to write the game and products.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "minecraft_minecoins";
const SLUG = "minecraft-giftcard";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/238b8354-c290-4a68-9434-fe57c6423a17.jpg";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["330_minecoins", "330 Minecoins", 330, 4.1200, 20],
  ["1720_minecoins", "1720 Minecoins", 1720, 6.3093, 10],
  ["3500_minecoins", "3500 Minecoins", 3500, 16.1099, 10],
  ["8800_minecoins", "8800 Minecoins", 8800, 49.5130, 10],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Minecraft Giftcard`);
  for (const [id, name, amount, cost, stock] of PRODUCTS) {
    console.log(`${id}: ${name} (${amount}), cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}, stock ${stock}`);
  }
  if (!APPLY) {
    console.log("Dry run only. Re-run with --apply to write the catalog.");
    return;
  }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Minecraft Giftcard",
      publisher: "Mojang Studios",
      description: "Minecraft Minecoins gift codes. Codes can be safely stored and redeemed later.",
      imageUrl: IMAGE,
      currencyName: "Minecoins",
      uidLabel: "Not required",
      uidExample: "No player ID required",
      supplierSlug: CATEGORY,
      active: true,
      deliveryMode: "DIRECT",
    },
    create: {
      slug: SLUG,
      name: "Minecraft Giftcard",
      publisher: "Mojang Studios",
      description: "Minecraft Minecoins gift codes. Codes can be safely stored and redeemed later.",
      imageUrl: IMAGE,
      currencyName: "Minecoins",
      uidLabel: "Not required",
      uidExample: "No player ID required",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 91,
      deliveryMode: "DIRECT",
    },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const [cardId, name, amount, cost, stock] = PRODUCTS[i];
    const supplierOfferId = `${CATEGORY}:${cardId}`;
    const data = {
      name,
      amount,
      bonus: 0,
      priceUsd: r2(cost * MARKUP),
      costUsd: cost,
      stock,
      imageUrl: IMAGE,
      supplierOfferId,
      active: stock > 0,
      sortOrder: i,
    };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }
  console.log(`Applied ${PRODUCTS.length} Minecraft Minecoins gift-card products.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
