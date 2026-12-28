import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const games = await prisma.game.findMany({
    select: { id: true, slug: true, name: true, active: true, featured: true, sortOrder: true, _count: { select: { products: true } } },
    orderBy: { sortOrder: "asc" },
  });
  console.log("GAMES:", games.length);
  for (const g of games) {
    console.log(`  ${g.slug} | ${g.name} | active=${g.active} featured=${g.featured} products=${g._count.products}`);
  }

  const products = await prisma.product.count();
  const activeProducts = await prisma.product.count({ where: { active: true } });
  console.log("PRODUCTS total:", products, "active:", activeProducts);

  const accounts = await prisma.account.count().catch(() => "n/a");
  const items = await prisma.item?.count?.().catch(() => "n/a");
  console.log("ACCOUNTS:", accounts, "ITEMS:", items);
}

main().finally(() => prisma.$disconnect());
