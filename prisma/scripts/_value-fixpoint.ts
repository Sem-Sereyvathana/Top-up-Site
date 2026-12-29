import { PrismaClient } from '@prisma/client';
import { isFirstTopUpProduct } from '../../lib/utils';
const prisma = new PrismaClient();

// Same logic as the analysis: per-game currency lanes, fixpoint over
// "cheapest stack of <=3 other packages in the same lane covers this size",
// cut to stack-0.01 when >= cost*1.02, else hide.
const SKIP = /pass|deal|membership|lucky|rebate|chest|spin|scratch|bundle|pack|premium\b|welkin|twilight/i;
const FR = /first top.?up|\+\d+/i;
const LANE_MATCH: Record<string, RegExp[]> = {
  'blood-strike': [/^\d+ ?BC$/i],
  'delta-force': [/^\d+ Delta Coins$/i],
  'free-fire-indonesia': [/^\d+ Diamonds$/i],
  'free-fire-kh': [/^\d+ Diamonds$/i],
  'free-fire-vietnam': [/^\d+ Diamonds$/i],
  'genshin-impact-global': [/^\d+( \+ \d+)? Genesis Crystals$/i],
  'honkai-impact-3rd-kh': [/^\d+ B-Chips$/i, /^\d+ Crystals$/i],
  'honor-of-kings': [/^\d+ Tokens$/i],
  'league-of-legends-kh': [/^\d+ RP$/i],
  'magic-chess-go-go-kh': [/^\d+ Diamonds$/i],
  'mobile-legends-kh': [/^\d+ Diamond$/i],
  'sausage-man': [/^\d+ Candies$/i],
  'stumble-guys': [/^\d+ Gems$/i, /^\d+ Tokens$/i],
  'valorant-indonesia': [/^\d+ VP$/i], 'valorant-kh': [/^\d+ VP$/i],
  'valorant-malaysia': [/^\d+ VP$/i], 'valorant-philippines': [/^\d+ VP$/i],
  'valorant-singapore': [/^\d+ VP$/i], 'valorant-vietnam': [/^\d+ VP$/i],
  'wild-rift-kh': [/^\d+ Wild Cores$/i],
  'zepeto': [/^\d+ ZEMS$/i, /^\d+ Coins$/i],
};

type Row = { id: string; name: string; u: number; price: number; cost: number | null; offer: string | null; hidden: boolean; locked: number | null; sortOrder: number; lane: string };

async function main() {
  const dry = process.argv.includes('--dry');
  const games = await prisma.game.findMany({ where: { active: true } });
  let cuts = 0, hides = 0;
  const seen = new Set<string>();
  for (const g of games) {
    const lanes = LANE_MATCH[g.slug];
    if (!lanes) continue;
    const rows = (await prisma.product.findMany({ where: { gameId: g.id, active: true }, orderBy: { sortOrder: 'asc' } }))
      .map(p => {
        let lane: string | null = null;
        for (const rx of lanes) if (rx.test(p.name)) { lane = rx.source; break; }
        return { p, lane } as { p: typeof p; lane: string | null };
      })
      .filter(x => x.lane && !SKIP.test(x.p.name) && !FR.test(x.p.name));
    if (!rows.length) continue;
    const items: Row[] = rows.map(({ p, lane }) => ({
      id: p.id, name: p.name, u: parseInt((p.amount ?? 0).toString()) || 0,
      price: p.priceUsd, cost: p.costUsd, offer: p.supplierOfferId, hidden: false,
      locked: p.lockedMarginPct, sortOrder: p.sortOrder, lane: lane!,
    })).filter(it => it.u > 0);
    if (items.length < 2) continue;

    for (let rnd = 0; rnd < 4; rnd++) {
      let changed = false;
      for (const t of items) {
        if (t.hidden || !t.cost) continue;
        const others = items.filter(o => o !== t && o.lane === t.lane && !o.hidden);
        let best: number | null = null;
        for (const o of others) if (o.u >= t.u) { const c = o.price; if (best === null || c < best) best = c; }
        for (let i = 0; i < others.length; i++) for (let j = i; j < others.length; j++) {
          if (others[i].u + others[j].u >= t.u) { const c = others[i].price + others[j].price; if (best === null || c < best) best = c; }
        }
        const smalls = others.slice().sort((a, b) => a.price - b.price).slice(0, 8);
        for (let i = 0; i < smalls.length; i++) for (let j = i; j < smalls.length; j++) for (let k = j; k < smalls.length; k++) {
          if (smalls[i].u + smalls[j].u + smalls[k].u >= t.u) {
            const c = smalls[i].price + smalls[j].price + smalls[k].price;
            if (best === null || c < best) best = c;
          }
        }
        if (best === null || best >= t.price - 0.005) continue;
        const floor = t.cost * 1.02;
        const target = Math.round((best - 0.01) * 100) / 100;
        if (target >= floor) {
          if (Math.abs(t.price - target) > 0.005) { t.price = target; cuts++; changed = true; }
        } else {
          t.hidden = true; hides++; changed = true;
        }
      }
      if (!changed) break;
    }

    for (const it of items) {
      if (seen.has(it.id)) continue;
      seen.add(it.id);
      const orig = (await prisma.product.findUnique({ where: { id: it.id } }))!;
      const doCut = Math.abs(orig.priceUsd - it.price) > 0.005;
      const doHide = it.hidden;
      if (!doCut && !doHide) continue;
      const marginPct = doCut ? Math.round(((it.price - it.cost) / it.price) * 10000) / 10000 : orig.lockedMarginPct;
      console.log(`${dry ? '[DRY] ' : ''}${doCut ? 'CUT  ' : 'HIDE '}${g.slug.padEnd(24)} ${it.name.padEnd(42)} $${orig.priceUsd.toFixed(2)}${doCut ? ` -> $${it.price.toFixed(2)} (margin ${marginPct}%)` : ''}`);
      if (!dry) {
        await prisma.product.update({
          where: { id: it.id },
          data: { ...(doCut ? { priceUsd: it.price, lockedMarginPct: marginPct } : {}), ...(doHide ? { active: false } : {}) },
        });
      }
    }
  }
  console.log(`\n${dry ? 'DRY RUN: ' : ''}${cuts} cuts, ${hides} hides`);
}
main().finally(() => prisma.$disconnect());
