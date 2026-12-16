import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");

// Catalog-only cleanup. These are the games the operator chose to keep/rebuild.
// This script never deletes users, orders, wallets, points, payments, settings,
// or Cloudinary assets. Referenced games/products are preserved safely.
const KEEP_SLUGS = new Set([
  "pubg-mobile-auto",
  "mobile-legends-kh",
  "mobile-legends-philippines",
  "mobile-legends-indonesia",
  "honkai-star-rail-asia",
  "delta-force",
  "blood-strike",
  "8-ball-pool",
  "free-fire-indonesia",
  "free-fire-my-sg",
  "roblox-giftcard",
]);

async function main() {
  const games = await prisma.game.findMany({
    where: { slug: { notIn: [...KEEP_SLUGS] } },
    include: {
      products: { select: { id: true, name: true, supplierOfferId: true, _count: { select: { orders: true, orderItems: true, promoCodes: true } } } },
      _count: { select: { orders: true, gameItemOrders: true, gameAccountOrders: true } },
    },
    orderBy: { sortOrder: "asc" },
  });

  let deletedProducts = 0;
  let preservedProducts = 0;
  let deletedGames = 0;
  let preservedGames = 0;

  for (const game of games) {
    const referencedGame = game._count.orders > 0 || game._count.gameItemOrders > 0 || game._count.gameAccountOrders > 0;
    const removableProducts = game.products.filter((p) => p._count.orders === 0 && p._count.orderItems === 0 && p._count.promoCodes === 0);
    const blockedProducts = game.products.length - removableProducts.length;

    console.log(`${APPLY ? "APPLY" : "DRY"} game ${game.slug}: ${game.products.length} products, ${removableProducts.length} removable, ${blockedProducts} referenced, gameRefs=${game._count.orders + game._count.gameItemOrders + game._count.gameAccountOrders}`);

    if (APPLY) {
      for (const product of removableProducts) {
        await prisma.product.delete({ where: { id: product.id } });
        deletedProducts++;
      }
    } else {
      deletedProducts += removableProducts.length;
    }
    preservedProducts += blockedProducts;

    if (!referencedGame && blockedProducts === 0) {
      if (APPLY) await prisma.game.delete({ where: { id: game.id } });
      deletedGames++;
      console.log(`  ${APPLY ? "deleted" : "would delete"} game ${game.name}`);
    } else {
      preservedGames++;
      console.log(`  preserved game ${game.name} because it has existing references`);
    }
  }

  const kept = await prisma.game.findMany({ where: { slug: { in: [...KEEP_SLUGS] } }, select: { slug: true, name: true, _count: { select: { products: true } } } });
  console.log(JSON.stringify({ mode: APPLY ? "apply" : "dry-run", keepSlugs: [...KEEP_SLUGS], keptGamesFound: kept, deletedGames, preservedGames, deletedProducts, preservedProducts }, null, 2));
  if (!APPLY) console.log("Dry run only. Re-run with --apply to delete only unreferenced catalog games/products outside the keep-list.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
