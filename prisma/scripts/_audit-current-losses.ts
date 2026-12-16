import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
async function main() {
  const rows = await prisma.product.findMany({
    where: {
      supplierOfferId: { not: null },
      costUsd: { not: null },
      game: { active: true, supplierSlug: { not: null } },
    },
    select: { name: true, priceUsd: true, costUsd: true, active: true, stock: true, game: { select: { slug: true, name: true } } },
    orderBy: [{ game: { slug: "asc" } }, { priceUsd: "asc" }],
  });
  const excluded = /roblox|robux|giftcard|gift.card|minecraft|telegram/i;
  const candidates = rows.filter((r) => !excluded.test(`${r.game.slug} ${r.game.name}`) && r.game.slug !== "full-ticket");
  const loss = candidates.filter((r) => (r.costUsd ?? 0) > r.priceUsd);
  const equal = candidates.filter((r) => (r.costUsd ?? 0) === r.priceUsd);
  console.log(JSON.stringify({
    counts: { checked: candidates.length, belowCost: loss.length, atCost: equal.length },
    belowCost: loss.map((r) => ({ game: r.game.slug, product: r.name, price: r.priceUsd, cost: r.costUsd, loss: Math.round(((r.costUsd ?? 0) - r.priceUsd) * 1000) / 1000, active: r.active, stock: r.stock })),
  }, null, 2));
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
