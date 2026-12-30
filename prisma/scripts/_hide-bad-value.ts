// Hide dominated / bad-value products (user-approved 2026-12-30):
// - FF-VN 566 Diamonds: beaten by 2x283 stack ($3.92 vs $3.93), 3% margin, cost floor blocks a cut.
// Stumble Guys 250 Gems NOT touched (cost-protected, not dominated).
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const HIDE = [
  { slug: 'free-fire-vietnam', name: '566 Diamonds' },
];

async function main() {
  for (const h of HIDE) {
    const g = await prisma.game.findUnique({ where: { slug: h.slug }, select: { id: true } });
    if (!g) { console.log('no game', h.slug); continue; }
    const p = await prisma.product.findFirst({ where: { gameId: g.id, name: h.name, active: true } });
    if (!p) { console.log('no active product', h.name); continue; }
    console.log(`HIDE ${h.slug} ${p.name} ($${p.priceUsd})`);
    await prisma.product.update({ where: { id: p.id }, data: { active: false } });
  }
  console.log('done');
}
main().finally(() => prisma.$disconnect());
