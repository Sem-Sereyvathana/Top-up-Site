import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

// The ML KH game (slug mobile-legends-global) first-top-up products: their
// names may not contain "First Top-Up", so match on the supplier offer id.
async function main() {
  const products = await prisma.product.findMany({
    where: {
      game: { slug: "mobile-legends-global" },
      supplierOfferId: { contains: "first_top_up" },
    },
    select: { name: true, priceUsd: true, active: true, stock: true, supplierOfferId: true },
    orderBy: { priceUsd: "asc" },
  });
  for (const p of products) {
    console.log(`${p.name} | $${Number(p.priceUsd).toFixed(2)} | active=${p.active} | stock=${p.stock ?? "∞"} | ${p.supplierOfferId}`);
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
