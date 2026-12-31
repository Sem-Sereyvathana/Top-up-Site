import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
for (const line of (require('fs').readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}
async function main() {
  const g = await prisma.game.findFirst({
    where: { slug: { contains: 'zepeto' } },
    include: { products: { select: { name: true, costUsd: true, supplierOfferId: true, active: true } } },
  });
  if (!g) { console.log('no zepeto game'); return; }
  console.log('game:', g.name, '|', g.slug);
  for (const p of g.products) {
    console.log(` - ${p.name} | cost ${p.costUsd} | offer ${p.supplierOfferId ?? '(none)'} | active ${p.active}`);
  }
}
main().finally(() => prisma.$disconnect());
