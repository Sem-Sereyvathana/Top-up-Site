import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  const g = await p.game.findMany({
    where: { slug: { in: ['genshin-impact-global', 'honkai-star-rail-global', 'league-of-legends-kh', 'valorant-kh'] } },
    select: { slug: true, name: true, imageUrl: true, active: true },
  });
  for (const x of g) console.log(x.slug.padEnd(26), 'active=' + x.active, x.imageUrl);
}
main().finally(() => p.$disconnect());
