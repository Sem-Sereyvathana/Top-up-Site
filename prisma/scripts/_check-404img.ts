import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  const a = await p.product.findMany({ where: { imageUrl: { contains: '1795425567' } }, select: { name: true } });
  console.log('rows w/ 1795425567 image:', a.length, a.map(x => x.name).slice(0, 5));
  const b = await p.product.findMany({ where: { imageUrl: { contains: 'd7e37d585d8ccf949f7b' } }, select: { name: true } });
  console.log('rows w/ d7e37d585 image:', b.length, b.map(x => x.name).slice(0, 5));
  const g = await p.game.findMany({
    where: {
      OR: [
        { bannerUrl: { contains: '1795425567' } }, { bannerUrl: { contains: 'd7e37d585d8ccf949f7b' } },
        { imageUrl: { contains: '1795425567' } }, { imageUrl: { contains: 'd7e37d585d8ccf949f7b' } },
      ],
    }, select: { name: true },
  });
  console.log('games w/ those images:', g.map(x => x.name));
}
main().finally(() => p.$disconnect());
