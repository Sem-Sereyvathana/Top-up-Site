import { PrismaClient } from '@prisma/client';

// Create 5 new Valorant regional games (ID, VN, PH, SG, MY) — prices matched to
// SabayStore minus $0.01 per the user's rule for games Kiraga doesn't cover.
// Clones the valorant-kh game record (uidLabel etc.) and B2G lane costs.
const GAMES = [
  {
    slug: 'valorant-indonesia', name: 'Valorant (Indonesia)', supplier: 'valorant_id',
    packs: [
      { amt: 475, code: 'VALORANT_ID_475', cost: 2.84, price: 3.19 },
      { amt: 1000, code: 'VALORANT_ID_1000', cost: 5.68, price: 6.39 },
      { amt: 2050, code: 'VALORANT_ID_2050', cost: 11.35, price: 12.78 },
      { amt: 3650, code: 'VALORANT_ID_3650', cost: 19.72, price: 22.21 },
      { amt: 5350, code: 'VALORANT_ID_5350', cost: 28.34, price: 31.93 },
      { amt: 11000, code: 'VALORANT_ID_11000', cost: 55.71, price: 62.77 },
    ],
  },
  {
    slug: 'valorant-vietnam', name: 'Valorant (Vietnam)', supplier: 'valorant_vn',
    packs: [
      { amt: 50, code: 'VALORANT_VN_50', cost: 0.39, price: 0.42 },
      { amt: 105, code: 'VALORANT_VN_105', cost: 0.78, price: 0.85 },
      { amt: 268, code: 'VALORANT_VN_268', cost: 1.95, price: 2.13 },
      { amt: 535, code: 'VALORANT_VN_535', cost: 3.92, price: 4.29 },
      { amt: 1100, code: 'VALORANT_VN_1100', cost: 7.83, price: 8.59 },
      { amt: 2895, code: 'VALORANT_VN_2895', cost: 19.56, price: 21.46 },
    ],
  },
  {
    slug: 'valorant-philippines', name: 'Valorant (Philippines)', supplier: 'valorant_ph',
    packs: [
      { amt: 475, code: 'VALORANT_PH_475', cost: 2.88, price: 3.16 },
      { amt: 1000, code: 'VALORANT_PH_1000', cost: 5.79, price: 6.35 },
      { amt: 2050, code: 'VALORANT_PH_2050', cost: 11.59, price: 12.73 },
      { amt: 3650, code: 'VALORANT_PH_3650', cost: 20.29, price: 22.31 },
      { amt: 5350, code: 'VALORANT_PH_5350', cost: 28.99, price: 31.87 },
      { amt: 11000, code: 'VALORANT_PH_11000', cost: 58.01, price: 63.77 },
    ],
  },
  {
    slug: 'valorant-singapore', name: 'Valorant (Singapore)', supplier: 'valorant_sg',
    packs: [
      { amt: 475, code: 'VALORANT_SG_475', cost: 5.06, price: 5.49 },
      { amt: 1000, code: 'VALORANT_SG_1000', cost: 10.14, price: 11.01 },
      { amt: 2050, code: 'VALORANT_SG_2050', cost: 19.57, price: 21.28 },
      { amt: 3650, code: 'VALORANT_SG_3650', cost: 34.08, price: 37.03 },
      { amt: 5350, code: 'VALORANT_SG_5350', cost: 48.6, price: 52.82 },
      { amt: 11000, code: 'VALORANT_SG_11000', cost: 97.93, price: 106.44 },
    ],
  },
  {
    slug: 'valorant-malaysia', name: 'Valorant (Malaysia)', supplier: 'valorant_my',
    packs: [
      { amt: 475, code: 'VALORANT_MY_475', cost: 3.96, price: 4.37 },
      { amt: 1000, code: 'VALORANT_MY_1000', cost: 8.15, price: 9.0 },
      { amt: 2050, code: 'VALORANT_MY_2050', cost: 15.9, price: 17.47 },
      { amt: 3650, code: 'VALORANT_MY_3650', cost: 27.76, price: 30.51 },
      { amt: 5350, code: 'VALORANT_MY_5350', cost: 39.59, price: 43.52 },
      { amt: 11000, code: 'VALORANT_MY_11000', cost: 79.36, price: 87.25 },
    ],
  },
];

async function main() {
  const p = new PrismaClient();
  const APPLY = process.argv.includes('--apply');
  const template = await p.game.findUnique({
    where: { slug: 'valorant-kh' },
    select: {
      uidLabel: true, uidExample: true, imageUrl: true, sortOrder: true,
      description: true, publisher: true, currencyName: true, deliveryMode: true,
    },
  });
  if (!template) throw new Error('valorant-kh template not found');

  for (const g of GAMES) {
    const exists = await p.game.findUnique({ where: { slug: g.slug }, select: { id: true } });
    if (exists) { console.log('EXISTS ' + g.slug); continue; }
    const margin0 = (g.packs[0].price - g.packs[0].cost) / g.packs[0].price;
    console.log(`CREATE ${g.slug} (${g.name}) supplier=${g.supplier} + ${g.packs.length} packs`);
    if (APPLY) {
      const game = await p.game.create({
        data: {
          slug: g.slug, name: g.name, supplierSlug: g.supplier,
          uidLabel: template.uidLabel, uidExample: template.uidExample,
          imageUrl: template.imageUrl, description: template.description,
          publisher: template.publisher, currencyName: template.currencyName,
          deliveryMode: template.deliveryMode,
          active: true, sortOrder: template.sortOrder,
        },
      });
      for (let i = 0; i < g.packs.length; i++) {
        const pk = g.packs[i];
        const margin = (pk.price - pk.cost) / pk.price;
        await p.product.create({
          data: {
            gameId: game.id, name: `${pk.amt} VP`, amount: pk.amt, bonus: 0,
            priceUsd: pk.price, costUsd: pk.cost, lockedMarginPct: margin,
            supplierOfferId: pk.code, active: true, sortOrder: i,
          },
        });
      }
    }
  }
  console.log(APPLY ? 'APPLIED' : 'DRY RUN (add --apply)');
  await p.$disconnect();
}
main();
