import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const rows = await p.product.findMany({ where: { active: true, supplierOfferId: { not: null }, game: { active: true } }, select: { name: true, amount: true, bonus: true, priceUsd: true, stock: true, supplierOfferId: true, game: { select: { slug: true, name: true, supplierSlug: true, currencyName: true } } }, orderBy: [{ game: { slug: "asc" } }, { amount: "asc" }] });
  console.log(JSON.stringify(rows, null, 2));
  await p.$disconnect();
})();
