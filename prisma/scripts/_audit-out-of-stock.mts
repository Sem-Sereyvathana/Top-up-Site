import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const rows = await p.product.findMany({ where: { active: true, stock: 0 }, select: { id: true, name: true, priceUsd: true, game: { select: { name: true, slug: true } } }, orderBy: [{ game: { sortOrder: "asc" } }, { name: "asc" }] });
  for (const r of rows) console.log(`${r.game.name} [${r.game.slug}] | ${r.name} | $${r.priceUsd.toFixed(2)}`);
  console.log(`TOTAL ${rows.length}`);
  await p.$disconnect();
})();
