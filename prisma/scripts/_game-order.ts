import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  const games = await p.game.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }] });
  for (const g of games) console.log(String(g.sortOrder).padStart(4), g.slug.padEnd(28), g.name.padEnd(30), g.featured ? 'FEATURED' : '');
}
main().finally(() => p.$disconnect());
