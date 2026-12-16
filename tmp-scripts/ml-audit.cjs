const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
const ids = {
  'cmx08nwjo002r4ll3ak3xff3o': 'INDO',
  'cmx03fwl60000nxmcf2hdq9mk': 'GLOBAL',
  'cmx08ntsc001s4ll3916le85j': 'PH',
  'cmx0i53h30000wntzhwigb3ma': 'SG',
};
p.product.findMany({
  where: { gameId: { in: Object.keys(ids) } },
  orderBy: [{ gameId: 'asc' }, { sortOrder: 'asc' }],
  select: { id: true, gameId: true, name: true, amount: true, bonus: true, imageUrl: true }
}).then(async rows => {
  const out = [];
  for (const r of rows) {
    const total = r.amount + r.bonus;
    let state = 'OK';
    let tail = '';
    if (r.imageUrl) tail = r.imageUrl.split('/').pop().replace(/\.[a-z]+$/, '').slice(-12);
    if (!r.imageUrl) state = 'NO_IMAGE';
    else if (r.imageUrl.includes('e1-4983-9435-fadbba0553b6')) state = 'GENERIC_COVER';
    if (r.amount === 0) state = 'NON_DIAMOND';
    out.push({ id: r.id, server: ids[r.gameId], name: r.name.trim(), total, state, tail, url: r.imageUrl || '' });
  }
  console.log(JSON.stringify(out, null, 0));
  await p.$disconnect();
}).catch(e => { console.error(e.message); process.exit(1); });
