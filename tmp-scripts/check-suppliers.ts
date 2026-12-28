import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
async function main() {
  const games = await p.game.findMany({
    where: { active: true },
    select: { slug: true, supplierSlug: true, _count: { select: { products: { where: { active: true } } } } },
    orderBy: { slug: "asc" },
  });
  for (const g of games) {
    console.log((g.supplierSlug ?? "(none)").padEnd(26), g.slug.padEnd(30), g._count.products + " active prods");
  }
  const inactive = await p.product.count({ where: { active: false } });
  console.log("\ninactive products:", inactive);
}
main().finally(() => p.$disconnect());
