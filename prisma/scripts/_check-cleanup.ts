import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
for (const line of (require('fs').readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}
async function main() {
  const g = await prisma.game.findFirst({ where: { slug: 'mobile-legends-kh' } });
  if (!g) return;
  const prods = await prisma.product.findMany({ where: { gameId: g.id }, select: { name: true, supplierOfferId: true, active: true } });
  const bad = prods.filter(p => /GLOBAL/i.test(p.supplierOfferId ?? ''));
  console.log(`MLBB KH products using MLBB_GLOBAL_* offers: ${bad.length}`);
  for (const p of bad) console.log(`  [${p.active ? 'ON' : 'off'}] ${p.name} | ${p.supplierOfferId}`);
}
main().finally(() => prisma.$disconnect());
