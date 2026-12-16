import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const updates = [
  { game: "mobile-legends-global", product: "429 Diamonds", price: 6.38 },
  { game: "mobile-legends-global", product: "Weekly Pass", price: 1.67 },
  { game: "mobile-legends-global", product: "Twilight Pass", price: 8.45 },
  { game: "free-fire-my-sg", product: "5600 Diamonds", price: 44.95 },
  { game: "free-fire-my-sg", product: "520 Diamonds", price: 4.60 },
  { game: "free-fire-my-sg", product: "11500 Diamonds", price: 94.95 },
  { game: "mobile-legends-singapore", product: "Weekly Pass", price: 1.99 },
] as const;

async function main() {
  const rows: Array<{ game: string; product: string; id: string; current: number; target: number }> = [];
  for (const item of updates) {
    const row = await prisma.product.findFirst({
      where: { game: { slug: item.game }, name: item.product },
      select: { id: true, name: true, priceUsd: true, game: { select: { slug: true } } },
    });
    if (!row) throw new Error(`Exact product not found: ${item.game} / ${item.product}`);
    rows.push({ game: row.game.slug, product: row.name, id: row.id, current: row.priceUsd, target: item.price });
  }
  console.log(JSON.stringify({ mode: APPLY ? "APPLY" : "DRY RUN", rows }, null, 2));
  if (!APPLY) return;
  for (const row of rows) {
    await prisma.product.update({ where: { id: row.id }, data: { priceUsd: row.target } });
  }
  console.log(`Applied ${rows.length} exact price updates.`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
