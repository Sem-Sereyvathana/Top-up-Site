import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

async function main() {
  const games = await p.game.findMany({ select: { id: true, slug: true, active: true, imageUrl: true } });
  const products = await p.product.findMany({ select: { gameId: true, imageUrl: true } });
  const byGame = new Map<string, number>();
  for (const pr of products) byGame.set(pr.gameId, (byGame.get(pr.gameId) || 0) + (pr.imageUrl ? 1 : 0));

  const FALLBACK = "d7e37d585d8ccf949f7b";
  const active = games.filter((g) => g.active);
  console.log("ACTIVE games with fallback placeholder image:");
  for (const g of active) {
    if (g.imageUrl.includes(FALLBACK)) {
      console.log(`  ${g.slug.padEnd(30)} (packages with own image: ${byGame.get(g.id) || 0})`);
    }
  }
  const n = active.filter((g) => g.imageUrl.includes(FALLBACK)).length;
  console.log(`\nfallback games: ${n} of ${active.length} active`);
  console.log(`products with own package image: ${products.filter((x) => x.imageUrl).length} of ${products.length}`);
}

main().finally(() => p.$disconnect());
