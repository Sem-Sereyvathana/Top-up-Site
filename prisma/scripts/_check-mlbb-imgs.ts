import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
for (const line of (require('fs').readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}

async function main() {
  const id_game = await prisma.game.findFirst({ where: { slug: 'mobile-legends-indonesia' } });
  const ph_game = await prisma.game.findFirst({ where: { slug: 'mobile-legends-philippines' } });

  if (id_game) {
    const count = await prisma.product.count({ where: { gameId: id_game.id, active: true } });
    const noImg = await prisma.product.count({ where: { gameId: id_game.id, active: true, imageUrl: null } });
    console.log(`MLBB ID: ${count} products, ${noImg} missing imageUrl`);
    if (noImg > 0 && noImg <= 5) {
      const prods = await prisma.product.findMany({ where: { gameId: id_game.id, active: true, imageUrl: null }, select: { name: true } });
      for (const p of prods) console.log(`  - ${p.name}`);
    }
  }

  if (ph_game) {
    const count = await prisma.product.count({ where: { gameId: ph_game.id, active: true } });
    const noImg = await prisma.product.count({ where: { gameId: ph_game.id, active: true, imageUrl: null } });
    console.log(`MLBB PH: ${count} products, ${noImg} missing imageUrl`);
    if (noImg > 0 && noImg <= 5) {
      const prods = await prisma.product.findMany({ where: { gameId: ph_game.id, active: true, imageUrl: null }, select: { name: true } });
      for (const p of prods) console.log(`  - ${p.name}`);
    }
  }
}

main().finally(() => prisma.$disconnect());
