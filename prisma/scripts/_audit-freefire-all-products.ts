import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
async function main() {
  const games = await prisma.game.findMany({
    where: { slug: { in: ["free-fire-my-sg", "free-fire-kh", "free-fire-level-up-pass"] } },
    select: { slug: true, products: { select: { id: true, name: true, active: true, priceUsd: true, supplierOfferId: true }, orderBy: { name: "asc" } } },
  });
  console.log(JSON.stringify(games, null, 2));
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
