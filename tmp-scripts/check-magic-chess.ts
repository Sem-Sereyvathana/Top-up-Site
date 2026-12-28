import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

async function main() {
  const mc = await p.game.findMany({
    where: { OR: [{ slug: { contains: "magic" } }, { name: { contains: "Magic" } }] },
    select: {
      id: true,
      slug: true,
      name: true,
      active: true,
      featured: true,
      supplierSlug: true,
      imageUrl: true,
      _count: { select: { products: true } },
    },
  });
  for (const g of mc) console.log(JSON.stringify({ ...g, imageUrl: g.imageUrl.slice(0, 70) }));
  await p.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
