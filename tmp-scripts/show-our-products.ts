import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
async function main() {
  const g = await p.game.findUnique({
    where: { slug: "free-fire-indonesia" },
    select: { products: { select: { name: true, priceUsd: true, supplierOfferId: true } } },
  });
  for (const x of g?.products ?? []) console.log((x.supplierOfferId ?? "").padEnd(42), x.name.padEnd(30), x.priceUsd.toFixed(2));
}
main().finally(() => p.$disconnect());
