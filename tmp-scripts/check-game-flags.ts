import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
async function main() {
  const games = await p.game.findMany({
    select: { slug: true, name: true, active: true, featured: true, sortOrder: true },
    orderBy: [{ featured: "desc" }, { sortOrder: "asc" }],
  });
  for (const g of games) console.log(`${g.active ? "ON " : "OFF"}  featured:${g.featured ? "Y" : "n"}  ${g.slug}`);
  console.log("featured count:", games.filter((g) => g.featured).length);
}
main().finally(() => p.$disconnect());
