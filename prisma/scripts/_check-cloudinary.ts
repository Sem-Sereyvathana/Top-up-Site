import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const rows = await prisma.product.findMany({ where: { imageUrl: { contains: 'cloudinary.com' } }, select: { id: true, name: true, imageUrl: true }, take: 8 });
  console.log('sample cloudinary product images:');
  for (const r of rows) console.log(' ', r.name.padEnd(30), r.imageUrl!.slice(0, 90));
  const broken = await prisma.product.findMany({ where: { OR: [{ imageUrl: { contains: '1795425556034-5a1d022760baa1c4' } }, { imageUrl: { contains: 'd7e37d585d8ccf949f7b' } }] }, select: { name: true, imageUrl: true } });
  console.log('\nrows using the two 404-ing images:', broken.length);
  for (const r of broken.slice(0, 8)) console.log(' ', r.name.padEnd(30), r.imageUrl!.slice(0, 90));
}
main().finally(() => prisma.$disconnect());
