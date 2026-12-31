import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
for (const line of (require('fs').readFileSync('.env','utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}
async function main(){
  const g = await prisma.game.findFirst({ where: { slug: '8-ball-pool' } });
  console.log('found:', g?.name);
  const hk = await prisma.game.findFirst({ where: { slug: 'honkai-impact-3rd-kh' } });
  console.log('honkai:', hk?.name);
  if (hk) {
    const prods = await prisma.product.findMany({ where: { gameId: hk.id }, select: { name: true, supplierOfferId: true } });
    for (const p of prods) console.log(p.name, '|', p.supplierOfferId);
  }
}
main().finally(()=>prisma.$disconnect());
