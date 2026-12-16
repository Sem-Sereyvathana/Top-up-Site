import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const rows = await p.product.findMany({
    where: {
      active: true,
      game: { slug: "blood-strike" },
      name: { contains: "DEAL", mode: "insensitive" },
    },
    select: { id: true, name: true, priceUsd: true, stock: true },
    orderBy: { name: "asc" },
  });
  for (const r of rows) console.log(`${r.name} | $${r.priceUsd.toFixed(2)} | stock=${r.stock ?? "unlimited"}`);
  console.log(`TOTAL ${rows.length}`);
  await p.$disconnect();
})().catch((e) => { console.error(e); process.exitCode = 1; });
