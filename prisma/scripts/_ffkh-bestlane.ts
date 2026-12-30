// FF-KH best-lane optimization (approved 2026-12-30):
// All 3 B2G lanes (freefire_kh, freefire_sgmy, freefire_sg) serve KH players.
// For each product: pick the cheapest lane, remap offer id, refresh cost,
// keep price = kiraga-0.01 where a Kiraga match exists, else keep price.
// Adds 25 Diamonds ($0.24 sg lane!). Read-only preview: pass --apply to write.
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
const prisma = new PrismaClient();
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const APPLY = process.argv.includes('--apply');
const snap = JSON.parse(fs.readFileSync('data/b2g-costs-latest.json', 'utf8'));
const LANE_MAP: Record<string, string> = { kh: 'freefire_kh', sgmy: 'freefire_sgmy', sg: 'freefire_sg' };
const lane = (key: string) => snap.games[LANE_MAP[key]] as Array<{ code: string; name: string; price: number }>;

// best lane per size (from the comparison table):
// 20: kh .17 | 25: sg .24 | 100: kh .87 | 205: kh 1.77 | 310: sgmy 2.71 | 420: kh 3.30
// 520: sgmy 4.54 | 650: kh 5.35 | 1060: sgmy 8.89 (=sg) | 1100: kh 8.79 | 2180: sgmy 17.95 (=sg)
// 2250: kh 17.69 | 5600: sgmy 44.63 | 11500: sgmy 91.94
// memberships: weekly kh 1.53 | lite kh .32 (=sgmy) | monthly sgmy 7.54
const PLAN: Array<{ size: string; offer: string; lane: string; cost: number }> = [
  { size: '20 Diamonds',    offer: 'FFKH_20DM',           lane: 'kh',   cost: 0.17 },
  { size: '25 Diamonds',    offer: 'FREEFIRE_SG_25',      lane: 'sg',   cost: 0.24 },
  { size: '100 Diamonds',   offer: 'FFKH_100DM',          lane: 'kh',   cost: 0.87 },
  { size: '205 Diamonds',   offer: 'FFKH_205DM',          lane: 'kh',   cost: 1.77 },
  { size: '310 Diamonds',   offer: 'FREEFIRE_SGMY_310',   lane: 'sgmy', cost: 2.71 },
  { size: '420 Diamonds',   offer: 'FFKH_420DM',          lane: 'kh',   cost: 3.30 },
  { size: '520 Diamonds',   offer: 'FREEFIRE_SGMY_520',   lane: 'sgmy', cost: 4.54 },
  { size: '650 Diamonds',   offer: 'FFKH_650DM',          lane: 'kh',   cost: 5.35 },
  { size: '1060 Diamonds',  offer: 'FREEFIRE_SGMY_1060',  lane: 'sgmy', cost: 8.89 },
  { size: '1100 Diamonds',  offer: 'FFKH_1100DM',         lane: 'kh',   cost: 8.79 },
  { size: '2180 Diamonds',  offer: 'FREEFIRE_SGMY_2180',  lane: 'sgmy', cost: 17.95 },
  { size: '2250 Diamonds',  offer: 'FFKH_2250DM',         lane: 'kh',   cost: 17.69 },
  { size: '5600 Diamonds',  offer: 'FREEFIRE_SGMY_5600',  lane: 'sgmy', cost: 44.63 },
  { size: '11500 Diamonds', offer: 'FREEFIRE_SGMY_11500', lane: 'sgmy', cost: 91.94 },
  { size: 'Weekly Membership',    offer: 'FFKH_WEEKLY',   lane: 'kh',   cost: 1.53 },
  { size: 'Weekly Lite Membership', offer: 'FFKH_WEEKLY_LITE', lane: 'kh', cost: 0.32 },
  { size: 'Monthly Membership',   offer: 'UNGS_FFSG_Monthly', lane: 'sgmy', cost: 7.54 },
];

// Kiraga price per name (exact, from kiraga-prices-latest.json today)
const KIRAGA: Record<string, number> = {
  '25 Diamonds': 0.30, '100 Diamonds': 0.99, '310 Diamonds': 2.85, '520 Diamonds': 4.65,
  '1060 Diamonds': 8.99, '2180 Diamonds': 18.49, '5600 Diamonds': 44.99, '11500 Diamonds': 94.99,
  'Weekly Membership': 1.59, 'Weekly Lite Membership': 0.35, 'Monthly Membership': 7.59,
};

async function main() {
  const ff = await prisma.game.findUnique({ where: { slug: 'free-fire-kh' } });
  if (!ff) return;

  for (const item of PLAN) {
    const cost = lane(item.lane).find(p => p.code === item.offer)?.price ?? item.cost;
    const existing = await prisma.product.findFirst({ where: { gameId: ff.id, name: item.size } });
    const kira = KIRAGA[item.size];

    if (!existing) {
      // only 25 Diamonds is genuinely new
      const price = kira ? r2(kira - 0.01) : r2(cost * 1.15);
      const margin = Math.round(((price - cost) / price) * 10000) / 10000;
      console.log(`ADD  ${item.size.padEnd(24)} $${price} | cost $${cost} (${item.lane}) | margin ${(margin * 100).toFixed(1)}%`);
      if (APPLY) await prisma.product.create({ data: {
        gameId: ff.id, name: item.size, amount: parseInt(item.size), bonus: 0,
        priceUsd: price, costUsd: cost, lockedMarginPct: margin,
        supplierOfferId: item.offer, active: true, sortOrder: 100,
      } as any });
      continue;
    }

    const oldCost = existing.costUsd == null ? null : Number(existing.costUsd);
    const price = kira ? r2(kira - 0.01) : Number(existing.priceUsd);
    const needCost = oldCost == null || Math.abs(oldCost - cost) > 0.005;
    const needOffer = existing.supplierOfferId !== item.offer;
    const needPrice = Math.abs(Number(existing.priceUsd) - price) > 0.005;
    if (!needCost && !needOffer && !needPrice) { console.log(`OK   ${item.size.padEnd(24)} $${price} cost $${cost} ${item.offer}`); continue; }
    const margin = Math.round(((price - cost) / price) * 10000) / 10000;
    const bits: string[] = [];
    if (needOffer) bits.push(`offer ${existing.supplierOfferId}->${item.offer}`);
    if (needCost) bits.push(`cost $${oldCost ?? '?'}->$${cost}`);
    if (needPrice) bits.push(`price $${existing.priceUsd}->$${price}`);
    console.log(`FIX  ${item.size.padEnd(24)} ${bits.join(' | ')} | margin ${(margin * 100).toFixed(1)}%${Number(existing.priceUsd) < cost ? '  *** WAS UNDERWATER vs new cost ***' : ''}`);
    if (APPLY) await prisma.product.update({
      where: { id: existing.id },
      data: {
        ...(needOffer ? { supplierOfferId: item.offer } : {}),
        ...(needCost ? { costUsd: cost } : {}),
        ...(needPrice ? { priceUsd: price } : {}),
        lockedMarginPct: margin,
        ...(existing.active ? {} : { active: true }),
      },
    });
  }
  console.log(APPLY ? 'APPLIED' : 'DRY RUN (add --apply)');
}
main().finally(() => prisma.$disconnect());
