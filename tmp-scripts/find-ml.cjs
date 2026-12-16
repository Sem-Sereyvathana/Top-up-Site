const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.game.findMany({
  where: { OR: [{ slug: { contains: 'mobile' } }, { name: { contains: 'Mobile' } }, { name: { contains: 'MLBB' } }] },
  select: { id: true, slug: true, name: true, currencyName: true }
}).then(async g => {
  console.log(JSON.stringify(g, null, 1));
  await p.$disconnect();
}).catch(e => { console.error(e.message); process.exit(1); });
