/**
 * Read-only: list all Mobile Legends products (amount + bonus + current image),
 * grouped by game, so we can see which totals lack a yellow-chest asset.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const games = await prisma.game.findMany({
    where: { slug: { startsWith: "mobile-legends" } },
    include: { products: { orderBy: [{ amount: "asc" }, { bonus: "asc" }] } },
    orderBy: { slug: "asc" },
  });
  for (const game of games) {
    console.log(`\n=== ${game.slug} (${game.products.length} products) ===`);
    for (const p of game.products) {
      const total = p.amount + p.bonus;
      const img = p.imageUrl ? p.imageUrl.slice(0, 90) : "(no image)";
      console.log(`${String(total).padStart(6)}  ${p.name}  |  ${img}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
