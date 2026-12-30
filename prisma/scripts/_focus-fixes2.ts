// Approved fixes (2026-12-30):
// 1. FF-KH offer-id remap to live FFKH_* codes + cost refresh:
//    weekly_membership->FFKH_WEEKLY, monthly_membership->FFKH_MONTHLY,
//    weekly_lite->FFKH_WEEKLY_LITE.
// 2. Hide MLBB 1220 Diamond (MLBB_1220 no longer exists on B2G).
// 3. Add FF-KH 1100 Diamonds @ $8.98 (B2G cost $8.79, Kiraga $8.99).
// 4. Remap FF-KH 2250 Diamonds to FFKH_2250DM (cost $17.69) — currently
//    offer FFKH_2250DM? no: active row 2250 has offer FFKH_2250DM already per
//    earlier check; verify and refresh cost. Also refresh FFKH diamond costs.
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
const prisma = new PrismaClient();
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const snap = JSON.parse(fs.readFileSync('data/b2g-costs-latest.json', 'utf8'));
const ffLane = new Map<string, number>();
for (const p of snap.games['freefire_kh']) ffLane.set(p.code, p.price);
const mlLane = new Map<string, number>();
for (const p of snap.games['mlbb']) mlLane.set(p.code, p.price);

async function main() {
  const ff = await prisma.game.findUnique({ where: { slug: 'free-fire-kh' } });
  const ml = await prisma.game.findUnique({ where: { slug: 'mobile-legends-kh' } });
  if (!ff || !ml) throw new Error('games missing');

  // --- 1. FF-KH offer remap + cost refresh ---
  const remap: Array<[string, string, string]> = [
    ['weekly_membership', 'FFKH_WEEKLY', 'Weekly Membership'],
    ['monthly_membership', 'FFKH_MONTHLY', 'Monthly Membership'],
    ['weekly_lite', 'FFKH_WEEKLY_LITE', 'Weekly Lite Membership'],
  ];
  for (const [oldOffer, newOffer, label] of remap) {
    const rows = await prisma.product.findMany({ where: { gameId: ff.id, supplierOfferId: oldOffer } });
    for (const p of rows) {
      const cost = ffLane.get(newOffer);
      if (cost == null) { console.log(`FF ${p.name}: ${newOffer} not on lane`); continue; }
      const price = Number(p.priceUsd);
      if (price < cost * 1.01) {
        console.log(`FF ${p.name.padEnd(28)} OFFER ${oldOffer}->${newOffer} SKIP: price $${price} < cost $${cost}*1.01 (would hide instead)`);
        continue;
      }
      const margin = Math.round(((price - cost) / price) * 10000) / 10000;
      console.log(`FF ${p.name.padEnd(28)} offer ${oldOffer} -> ${newOffer} | cost $${cost} | price $${price} | margin ${(margin * 100).toFixed(1)}%${p.active ? '' : ' (inactive row)'}`);
      await prisma.product.update({ where: { id: p.id }, data: { supplierOfferId: newOffer, costUsd: cost, lockedMarginPct: margin } });
    }
  }

  // refresh costs for FFKH_* diamond rows already on the right code
  for (const p of await prisma.product.findMany({ where: { gameId: ff.id, supplierOfferId: { startsWith: 'FFKH_' } } })) {
    const cost = ffLane.get(p.supplierOfferId!);
    if (cost == null) continue;
    if (p.costUsd != null && Math.abs(Number(p.costUsd) - cost) <= 0.005) continue;
    const price = Number(p.priceUsd);
    const margin = Math.round(((price - cost) / price) * 10000) / 10000;
    console.log(`FF ${p.name.padEnd(28)} cost $${p.costUsd} -> $${cost} | margin ${(margin * 100).toFixed(1)}%`);
    await prisma.product.update({ where: { id: p.id }, data: { costUsd: cost, lockedMarginPct: margin } });
  }

  // --- 2. Hide MLBB 1220 Diamond ---
  const broken = await prisma.product.findFirst({ where: { gameId: ml.id, supplierOfferId: { contains: 'MLBB_1220' }, active: true } });
  if (broken) {
    console.log(`MLBB HIDE ${broken.name} ($${broken.priceUsd}) — MLBB_1220 gone from B2G`);
    await prisma.product.update({ where: { id: broken.id }, data: { active: false } });
  } else console.log('MLBB 1220: no active row found');

  // --- 3. Add FF-KH 1100 Diamonds @ Kiraga-0.01 ---
  const kira1100 = 8.99;
  const existing = await prisma.product.findFirst({ where: { gameId: ff.id, name: { contains: '1100' } } });
  if (existing) {
    console.log(`FF 1100 Diamonds already exists (active=${existing.active}, offer=${existing.supplierOfferId}) — updating offer/cost/price`);
    const cost = ffLane.get('FFKH_1100DM')!;
    const price = r2(kira1100 - 0.01);
    const margin = Math.round(((price - cost) / price) * 10000) / 10000;
    await prisma.product.update({ where: { id: existing.id }, data: { supplierOfferId: 'FFKH_1100DM', costUsd: cost, priceUsd: price, lockedMarginPct: margin, active: true } });
    console.log(`  -> $${price} | cost $${cost} | margin ${(margin * 100).toFixed(1)}%`);
  } else {
    const count = await prisma.product.count({ where: { gameId: ff.id } });
    const cost = ffLane.get('FFKH_1100DM')!;
    const price = r2(kira1100 - 0.01);
    const margin = Math.round(((price - cost) / price) * 10000) / 10000;
    console.log(`FF ADD 1100 Diamonds | $${price} | cost $${cost} | margin ${(margin * 100).toFixed(1)}%`);
    await prisma.product.create({ data: {
      gameId: ff.id, name: '1100 Diamonds', amount: 1100, bonus: 0,
      priceUsd: price, costUsd: cost, lockedMarginPct: margin,
      supplierOfferId: 'FFKH_1100DM', active: true, sortOrder: count,
    } as any });
  }

  console.log('done');
}
main().finally(() => prisma.$disconnect());
