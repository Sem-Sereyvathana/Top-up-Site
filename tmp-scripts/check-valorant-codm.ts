import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

async function main() {
  for (const slug of ["valorant-kh", "call-of-duty-mobile-in", "valorant-id", "valorant-ph", "valorant-sg"]) {
    const g = await p.game.findUnique({
      where: { slug },
      include: { products: { select: { name: true, priceUsd: true, active: true } } },
    });
    if (!g) {
      console.log(`${slug}: NOT IN DB`);
      continue;
    }
    console.log(
      `${slug}: active=${g.active} featured=${g.featured} sortOrder=${g.sortOrder} products=${g.products.length} activeProducts=${g.products.filter((x) => x.active).length}`
    );
  }
  await p.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
