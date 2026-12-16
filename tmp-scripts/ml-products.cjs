const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
const ids = [
  'cmx08nwjo002r4ll3ak3xff3o', // indo
  'cmx03fwl60000nxmcf2hdq9mk', // global/kh
  'cmx08ntsc001s4ll3916le85j', // ph
  'cmx0i53h30000wntzhwigb3ma', // sg
];
p.product.findMany({
  where: { gameId: { in: ids } },
  orderBy: [{ gameId: 'asc' }, { sortOrder: 'asc' }],
  select: { id: true, gameId: true, name: true, amount: true, bonus: true, imageUrl: true, active: true, sortOrder: true }
}).then(async rows => {
  const names = { cmx08nwjo002r4ll3ak3xff3o: 'INDO', cmx03fwl60000nxmcf2hdq9mk: 'GLOBAL-KH', cmx08ntsc001s4ll3916le85j: 'PH', cmx0i53h30000wntzhwigb3ma: 'SG' };
  for (const r of rows) {
    console.log(`${names[r.gameId] || r.gameId} | ${r.name} | amount=${r.amount} bonus=${r.bonus} | img=${r.imageUrl ? r.imageUrl.slice(-30) : 'NULL'} | active=${r.active}`);
  }
  await p.$disconnect();
}).catch(e => { console.error(e.message); process.exit(1); });
