// Catalog cleanup + MLBB Indonesia/Philippines rebuild on B2G lanes.
//
//   A. Genshin Impact (genshin-impact, dead dupe, no offers) -> game.active=false
//   B. Minecraft Giftcard -> game.active=false
//   C. Free Fire: Philippines -> rename "Free Fire PH"
//   D. MLBB Indonesia: delete FazerCards-era offers, rebuild on MLBB_GLOBAL_* (B2G)
//   E. MLBB Philippines: delete FazerCards-era offers, rebuild on MLBB_PH_* (B2G),
//      keep the 2 already-B2G passes
//   F. 8 Ball Pool: rename "X Coins / Cash" -> per-offer currency
//   G. Honkai Impact 3rd (KH): rename "X Crystals / B-Chips" -> per-offer currency
//
// Usage: npx tsx prisma/scripts/_catalog-cleanup.ts            (dry run)
//        npx tsx prisma/scripts/_catalog-cleanup.ts --apply    (write)
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
for (const line of (require('fs').readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}

const APPLY = process.argv.includes('--apply');

// live B2G snapshot
const snap = JSON.parse(require('fs').readFileSync('data/b2g-costs-latest.json', 'utf8'));
const productsOf = (gc: string) => snap.games[gc] ?? [];

// B2G live costs (fetched this session)
const MLBB_GLOBAL: Record<string, number> = Object.fromEntries(productsOf('mlbb_global').map((p: any) => [p.code ?? p.product_code, p.price ?? p.sell_price]));
const MLBB_PH: Record<string, number> = Object.fromEntries(productsOf('mlbb_ph').map((p: any) => [p.code ?? p.product_code, p.price ?? p.sell_price]));

// price rule: thin margin, matches KH-page style (small +5%, mid +2.5%, big +1.5%)
function priceFor(cost: number): number {
  const pct = cost <= 2 ? 0.055 : cost <= 10 ? 0.03 : cost <= 50 ? 0.02 : 0.015;
  return Math.round(cost * (1 + pct) * 100) / 100;
}

// which B2G diamond SKUs to build pages from
const GLOBAL_DIAMONDS = [5, 12, 19, 28, 44, 59, 85, 170, 240, 296, 408, 568, 875, 2010, 4830];
const PH_DIAMONDS = [5, 11, 16, 22, 33, 55, 56, 78, 112, 145, 165, 223, 275, 336, 565, 570, 738, 962, 1163, 1499, 1956, 2398, 2968, 3897, 6042, 9603];

// FR bonus packs (first top-up) mirror what KH carries: same buy-1-get-1 shape.
// B2G global lane has no FR SKUs; like KH, FR pages sell the equivalent amount
// using the nearest SKU (55 for 50+50, 165 for 150+150, etc.)
const FR_PACKS: Array<{ label: string; offer: string }> = [
  { label: '50 + 50', offer: 'MLBB_GLOBAL_55' },
  { label: '150 + 150', offer: 'MLBB_GLOBAL_165' },
  { label: '250 + 250', offer: 'MLBB_GLOBAL_275' },
  { label: '500 + 500', offer: 'MLBB_GLOBAL_565' },
];
const PH_FR_PACKS: Array<{ label: string; offer: string }> = [
  { label: '50 + 5', offer: 'MLBB_PH_56' },
  { label: '150 + 15', offer: 'MLBB_PH_165' },
  { label: '250 + 25', offer: 'MLBB_PH_275' },
  { label: '500 + 65', offer: 'MLBB_PH_570' },
];

async function main() {
  console.log(APPLY ? '=== APPLY ===' : '=== DRY RUN (add --apply) ===');

  // --- A/B: game deactivations ---
  for (const slug of ['genshin-impact', 'minecraft-giftcard']) {
    const g = await prisma.game.findFirst({ where: { slug } });
    if (g?.active) { console.log(`[game-off] ${g.name}`); if (APPLY) await prisma.game.update({ where: { id: g.id }, data: { active: false } }); }
    else console.log(`[game-off] ${slug} already off/not found`);
  }

  // --- C: FF Philippines rename ---
  const fph = await prisma.game.findFirst({ where: { slug: 'free-fire-philippines' } });
  if (fph && fph.name !== 'Free Fire PH') {
    console.log(`[rename-game] "${fph.name}" -> "Free Fire PH"`);
    if (APPLY) await prisma.game.update({ where: { id: fph.id }, data: { name: 'Free Fire PH' } });
  }

  // --- D/E: MLBB Indonesia + Philippines rebuild ---
  async function rebuild(slug: string, lane: Record<string, number>, diamonds: number[], passes: Array<[string, string]>, frPacks: Array<{ label: string; offer: string }>, frNote: boolean) {
    const g = await prisma.game.findFirst({ where: { slug } });
    if (!g) { console.log(`[rebuild] ${slug} NOT FOUND`); return; }

    // delete every existing product (they are all FazerCards-era or stale)
    const existing = await prisma.product.findMany({ where: { gameId: g.id }, select: { id: true, name: true, supplierOfferId: true, active: true } });
    for (const p of existing) {
      console.log(`  [del] ${p.name} [${p.supplierOfferId}] active=${p.active}`);
      if (APPLY) await prisma.product.delete({ where: { id: p.id } });
    }

    // build from B2G lane
    let n = 0;
    for (const d of diamonds) {
      const code = Object.keys(lane).find(c => /_(\d+)$/.test(c) && parseInt(c.match(/_(\d+)$/)[1], 10) === d);
      if (!code) { console.log(`  [miss] no B2G sku for ${d}`); continue; }
      const cost = lane[code];
      const name = frNote && false ? '' : `${d} Diamonds`;
      console.log(`  [new] ${name} | ${code} | cost ${cost} | price ${priceFor(cost)}`);
      if (APPLY) await prisma.product.create({ data: { gameId: g.id, name, amount: d, priceUsd: priceFor(cost), costUsd: cost, supplierOfferId: code, active: true, sortOrder: n } });
      n++;
    }
    for (const [label, code] of passes) {
      const cost = lane[code];
      if (!cost) { console.log(`  [miss] pass ${code}`); continue; }
      console.log(`  [new] ${label} | ${code} | cost ${cost} | price ${priceFor(cost)}`);
      if (APPLY) await prisma.product.create({ data: { gameId: g.id, name: label, amount: 0, priceUsd: priceFor(cost), costUsd: cost, supplierOfferId: code, active: true, sortOrder: n } });
      n++;
    }
    for (const fr of frPacks) {
      const cost = lane[fr.offer];
      if (!cost) { console.log(`  [miss] fr ${fr.offer}`); continue; }
      const name = `${fr.label} Diamonds (First Top-Up Bonus)`;
      console.log(`  [new] ${name} | ${fr.offer} | cost ${cost} | price ${priceFor(cost)}`);
      if (APPLY) await prisma.product.create({ data: { gameId: g.id, name, amount: parseInt(fr.label.replace(/\s.*$/, ''), 10), priceUsd: priceFor(cost), costUsd: cost, supplierOfferId: fr.offer, active: true, sortOrder: n } });
      n++;
    }
    console.log(`  -> ${n} packages`);
  }

  console.log('\n-- MLBB Indonesia (mlbb_global) --');
  await rebuild('mobile-legends-indonesia', MLBB_GLOBAL, GLOBAL_DIAMONDS, [
    ['Weekly Pass', 'MLBB_GLOBAL_Weekly'],
    ['Weekly Elite Pack', 'MLBB_GLOBAL_Weekly_Elite_Pack'],
    ['Monthly Elite Pack', 'MLBB_GLOBAL_Monthly_Elite_Pack'],
    ['Twilight Pass', 'MLBB_GLOBAL_Twilight'],
  ], FR_PACKS, true);

  console.log('\n-- MLBB Philippines (mlbb_ph) --');
  await rebuild('mobile-legends-philippines', MLBB_PH, PH_DIAMONDS, [
    ['Weekly Diamond Pass', 'MLBB_PH_Weekly_Diamond_Pass'],
    ['Weekly Elite Pack', 'MLBB_PH_Weekly_Elite_Pack'],
    ['Monthly Elite Pack', 'MLBB_PH_Monthly_Elite_Pack'],
    ['Twilight Pass', 'MLBB_PH_Twilight'],
  ], PH_FR_PACKS, true);

  // --- F: 8 Ball Pool renames ---
  const b8 = await prisma.game.findFirst({ where: { slug: '8-ball-pool' } });
  if (b8) {
    const prods = await prisma.product.findMany({ where: { gameId: b8.id }, select: { id: true, name: true, supplierOfferId: true } });
    for (const p of prods) {
      const offer = p.supplierOfferId ?? '';
      // coin offers embed the amount with a spacer: MLBB_.._256_000_Coins
      const mCoins = offer.match(/_(\d+(?:_\d+)*)_Coins$/);   // "256_000" -> "256_000"
      const mCash = offer.match(/_(\d+)_Cash$/);
      let finalName: string | null = null;
      if (mCoins) finalName = `${mCoins[1].replace(/_/g, ' ')} Coins`;
      else if (mCash) finalName = `${mCash[1]} Cash`;
      if (finalName && finalName !== p.name) {
        console.log(`[b8] "${p.name}" -> "${finalName}" [${offer}]`);
        if (APPLY) await prisma.product.update({ where: { id: p.id }, data: { name: finalName } });
      }
    }
  }

  // --- G: Honkai renames ---
  const hk = await prisma.game.findFirst({ where: { slug: 'honkai-impact-3rd-kh' } });
  if (hk) {
    const prods = await prisma.product.findMany({ where: { gameId: hk.id }, select: { id: true, name: true, supplierOfferId: true } });
    for (const p of prods) {
      const offer = p.supplierOfferId ?? '';
      const num = offer.match(/^(\d+)_/)?.[1];
      if (!num) continue;
      const kind = offer.endsWith('_crystals') ? 'Crystals' : offer.endsWith('_b_chips') ? 'B-Chips' : null;
      if (!kind) continue;
      const newName = `${num} ${kind}`;
      if (newName !== p.name) {
        console.log(`[honkai] "${p.name}" -> "${newName}" [${offer}]`);
        if (APPLY) await prisma.product.update({ where: { id: p.id }, data: { name: newName } });
      }
    }
  }

  console.log(APPLY ? '\nAPPLIED' : '\nDRY RUN complete');
}
main().finally(() => prisma.$disconnect());
