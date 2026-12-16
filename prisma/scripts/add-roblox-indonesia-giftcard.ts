import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;

const CATEGORY = "roblox_id";
const SLUG = "robux-giftcard";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/95538766-ac96-467d-9675-3d9e0baa7b1e.webp";
const PRODUCTS = [
  { id: "50000_idr", name: "279 Robux", amount: 279, cost: 2.5029, stock: 1465 },
  { id: "65000_idr", name: "362 Robux", amount: 362, cost: 3.2754, stock: 607 },
  { id: "100000_idr", name: "557 Robux", amount: 557, cost: 5.0058, stock: 341 },
  { id: "300000_idr", name: "1,671 Robux", amount: 1671, cost: 16.07, stock: 250 },
  { id: "500000_idr", name: "2,785 Robux", amount: 2785, cost: 26.4827, stock: 10 },
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Roblox Indonesia gift cards`);
  for (const p of PRODUCTS) {
    const priceUsd = r2(p.cost * MARKUP);
    console.log(`${p.id}: cost $${p.cost.toFixed(4)} -> sell $${priceUsd.toFixed(2)}, supplier stock ${p.stock}`);
  }
  if (!APPLY) {
    console.log("Dry run only. Re-run with --apply to write the game and products.");
    return;
  }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: {
      name: "Robux Giftcard",
      description: "Roblox Indonesia gift cards delivered as redeemable Robux codes.",
      imageUrl: IMAGE,
      currencyName: "Robux",
      uidLabel: "Not required",
      supplierSlug: CATEGORY,
      active: true,
    },
    create: {
      slug: SLUG,
      name: "Robux Giftcard",
      description: "Roblox Indonesia gift cards delivered as redeemable Robux codes.",
      imageUrl: IMAGE,
      currencyName: "Robux",
      uidLabel: "Not required",
      uidExample: "No player ID required",
      supplierSlug: CATEGORY,
      active: true,
      featured: false,
      sortOrder: 90,
      deliveryMode: "DIRECT",
    },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const p = PRODUCTS[i];
    const supplierOfferId = `${CATEGORY}:${p.id}`;
    const data = {
      name: p.name,
      amount: p.amount,
      bonus: 0,
      priceUsd: r2(p.cost * MARKUP),
      costUsd: p.cost,
      stock: p.stock,
      imageUrl: IMAGE,
      supplierOfferId,
      active: p.stock > 0,
      sortOrder: i,
    };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }

  console.log(`Applied ${PRODUCTS.length} Roblox Indonesia gift-card products to ${game.slug}.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
