/**
 * Restores the reduced Robux Send and Robux Quick Login catalog.
 *
 * Non-destructive:
 * - Upserts only the selected packages.
 * - Preserves existing package prices and admin settings when a matching
 *   package already exists.
 * - Deactivates other packages for these two games instead of deleting them,
 *   so historical orders remain valid.
 * - Never changes orders, users, reseller rates, or Robux stock.
 *
 * Usage:
 *   npx tsx prisma/scripts/restore-robux-catalog.ts
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const CATALOG = [
  {
    slug: "robux-send",
    name: "Robux Send",
    publisher: "Roblox",
    description: "Buy Robux sent directly to your Roblox account.",
    currencyName: "Robux",
    uidLabel: "Roblox Username",
    uidExample: "Builderman",
    sortOrder: 0,
    packages: [
      [50, 0.60, 2500],
      [100, 1.00, 4100],
      [500, 4.50, 18300],
      [1000, 9.00, 36500],
    ],
  },
  {
    slug: "robux-quick-login",
    name: "Robux Quick Login",
    publisher: "Roblox",
    description: "Buy Robux with Quick Login — done in 2-3 minutes.",
    currencyName: "Robux",
    uidLabel: "Roblox Username",
    uidExample: "Builderman",
    sortOrder: 1,
    packages: [
      [80, 0.90, 3700],
      [500, 4.35, 17900],
      [1000, 8.50, 35300],
      [5000, 42.50, 172500],
    ],
  },
] as const;

async function main() {
  let createdGames = 0;
  let createdProducts = 0;
  let deactivatedProducts = 0;

  for (const entry of CATALOG) {
    const existingGame = await prisma.game.findUnique({
      where: { slug: entry.slug },
      select: { id: true, imageUrl: true, bannerUrl: true },
    });

    const roblox = existingGame
      ? null
      : await prisma.game.findUnique({
          where: { slug: "roblox" },
          select: { imageUrl: true, bannerUrl: true },
        });

    const game = await prisma.game.upsert({
      where: { slug: entry.slug },
      update: {
        name: entry.name,
        publisher: entry.publisher,
        description: entry.description,
        currencyName: entry.currencyName,
        uidLabel: entry.uidLabel,
        uidExample: entry.uidExample,
        // These are operator-delivered products, never FazerCards products.
        supplierSlug: null,
        active: true,
        sortOrder: entry.sortOrder,
      },
      create: {
        slug: entry.slug,
        name: entry.name,
        publisher: entry.publisher,
        description: entry.description,
        imageUrl: roblox?.imageUrl ?? "",
        bannerUrl: roblox?.bannerUrl ?? null,
        currencyName: entry.currencyName,
        uidLabel: entry.uidLabel,
        uidExample: entry.uidExample,
        active: true,
        deliveryMode: entry.slug === "robux-quick-login" ? "MANUAL" : "DIRECT",
        sortOrder: entry.sortOrder,
      },
    });

    if (!existingGame) createdGames++;

    const keepAmounts = entry.packages.map(([amount]) => amount);
    const oldProducts = await prisma.product.findMany({
      where: { gameId: game.id, amount: { notIn: keepAmounts } },
      select: { id: true, active: true },
    });
    const deactivated = await prisma.product.updateMany({
      where: { gameId: game.id, amount: { notIn: keepAmounts }, active: true },
      data: { active: false, supplierOfferId: null },
    });
    deactivatedProducts += deactivated.count;

    for (let i = 0; i < entry.packages.length; i++) {
      const [amount, priceUsd, priceKhr] = entry.packages[i];
      const existing = await prisma.product.findFirst({
        where: { gameId: game.id, amount },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });

      if (existing) {
        await prisma.product.update({
          where: { id: existing.id },
          data: {
            name: `${amount.toLocaleString("en-US")} Robux`,
            active: true,
            sortOrder: i,
            supplierOfferId: null,
            // Deliberately do not overwrite priceUsd/priceKhr, allowing admins
            // to preserve prices they already customized.
          },
        });
      } else {
        await prisma.product.create({
          data: {
            gameId: game.id,
            name: `${amount.toLocaleString("en-US")} Robux`,
            amount,
            bonus: 0,
            priceUsd,
            priceKhr,
            active: true,
            stock: null,
            supplierOfferId: null,
            sortOrder: i,
          },
        });
        createdProducts++;
      }
    }

    console.log(`${entry.name}: ${entry.packages.length} active package(s), ${oldProducts.length} old package(s) retained inactive`);
  }

  console.log(`Restored catalog: ${createdGames} game(s), ${createdProducts} product(s) created, ${deactivatedProducts} product(s) deactivated.`);
  console.log("Existing orders, reseller rates, users, and Robux stock were not changed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
