import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  const bad1 = await p.game.findMany({ where: { imageUrl: { contains: '1795425567/topupwebsite' } }, select: { name: true } });
  const bad2 = await p.game.findMany({ where: { imageUrl: { contains: 'd7e37d585d8ccf949f7b' } }, select: { name: true } });
  console.log('games with dead LoL image (1795425567):', bad1.length, bad1.map(x => x.name));
  console.log('games with dead Valorant image (d7e37d585):', bad2.length, bad2.map(x => x.name));
}
main().finally(() => p.$disconnect());
