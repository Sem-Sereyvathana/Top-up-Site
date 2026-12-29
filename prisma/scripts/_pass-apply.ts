import { PrismaClient } from '@prisma/client';
async function main() {
const p = new PrismaClient();
const APPLY = process.argv.includes('--apply');

type Change =
  | { kind: 'reprice'; slug: string; name: string; price: number }
  | { kind: 'swap'; slug: string; name: string; offer: string; cost: number; price: number }
  | { kind: 'add'; slug: string; name: string; offer: string; cost: number; price: number };

const CHANGES: Change[] = [
  // reprice only (cost unchanged)
  { kind: 'reprice', slug: 'honor-of-kings', name: 'Weekly Card', price: 0.92 },
  { kind: 'reprice', slug: 'honor-of-kings', name: 'Weekly Card Plus', price: 2.70 },
  { kind: 'reprice', slug: 'magic-chess-go-go-kh', name: 'Weekly Card', price: 1.77 },
  { kind: 'reprice', slug: 'pubg-mobile-auto', name: 'Elite Pass LV1-100', price: 10.68 },
  { kind: 'reprice', slug: 'pubg-mobile-auto', name: 'Weekly Deal Pack 1', price: 0.85 },
  { kind: 'reprice', slug: 'free-fire-kh', name: 'Weekly x2', price: 3.17 },
  { kind: 'reprice', slug: 'mobile-legends-philippines', name: 'Weekly Diamond Pass', price: 1.80 },
  { kind: 'reprice', slug: 'delta-force', name: 'Season Pass Operations Special', price: 4.24 },
  { kind: 'reprice', slug: 'delta-force', name: 'Season Pass Warfare Special', price: 4.24 },
  { kind: 'reprice', slug: 'delta-force', name: 'Season Pass Delta Force Deluxe', price: 5.89 },
  // cheaper-lane code swap + reprice (MLBB-KH passes onto the regionless lane)
  { kind: 'swap', slug: 'mobile-legends-kh', name: 'Weekly elite bundle', offer: 'MLBB_Weekly_Elite_Pack', cost: 0.78, price: 0.84 },
  { kind: 'swap', slug: 'mobile-legends-kh', name: 'Monthly epic bundle', offer: 'MLBB_Monthly_Elite_Pack', cost: 3.99, price: 4.18 },
  // margin-only swaps (price unchanged, cheaper supplier code)
  { kind: 'swap', slug: 'free-fire-indonesia', name: 'Weekly Membership', offer: 'FFID-WEEKLY-X1', cost: 1.55, price: 1.91 },
  { kind: 'swap', slug: 'free-fire-indonesia', name: 'Monthly Membership', offer: 'FFID-MONTHLY-X1', cost: 4.64, price: 5.70 },
  { kind: 'swap', slug: 'blood-strike', name: 'Level Up Pass', offer: 'BLOODSTRIKE_Level_Up_Pass', cost: 1.62, price: 1.77 },
  { kind: 'swap', slug: 'blood-strike', name: 'Strike Pass Elite', offer: 'BLOODSTRIKE_Strike_Pass_Elite', cost: 3.24, price: 3.49 },
  // new packages (Kiraga sells them, we don't)
  { kind: 'add', slug: 'mobile-legends-kh', name: 'Weekly Pass', offer: 'MLBB_Weekly', cost: 1.56, price: 1.67 },
  { kind: 'add', slug: 'mobile-legends-kh', name: 'Twilight Pass', offer: 'MLBB_Twilight', cost: 8.20, price: 8.49 },
  { kind: 'add', slug: 'mobile-legends-philippines', name: 'Twilight Pass', offer: 'MLBB_PH_Twilight', cost: 8.13, price: 8.58 },
];

for (const c of CHANGES) {
  const game = await p.game.findUnique({ where: { slug: c.slug }, select: { id: true, slug: true } });
  if (!game) { console.log('SKIP (no game): ' + c.slug); continue; }
  if (c.kind === 'add') {
    const exists = await p.product.findFirst({ where: { gameId: game.id, name: c.name } });
    if (exists) { console.log('ADD EXISTS already: ' + c.slug + ' ' + c.name); continue; }
    const sibling = await p.product.findFirst({ where: { gameId: game.id, supplierOfferId: { not: null } }, orderBy: { sortOrder: 'asc' } });
    const margin = (c.price - c.cost) / c.price;
    console.log(`ADD ${c.slug} | ${c.name} | $${c.price} (cost $${c.cost}, margin ${(margin*100).toFixed(1)}%)`);
    if (APPLY) {
      await p.product.create({ data: {
        gameId: game.id, name: c.name, amount: 0, bonus: 0,
        priceUsd: c.price, costUsd: c.cost, lockedMarginPct: margin,
        supplierOfferId: c.offer, active: true,
        sortOrder: sibling?.sortOrder ?? 9999,
        imageUrl: sibling?.imageUrl ?? null, badge: sibling?.badge ?? null,
      }});
    }
    continue;
  }
  const pkg = await p.product.findFirst({ where: { gameId: game.id, name: c.name, active: true } });
  if (!pkg) { console.log('SKIP (no pkg): ' + c.slug + ' | ' + c.name); continue; }
  const cost = c.kind === 'swap' ? c.cost : Number(pkg.costUsd ?? 0);
  const margin = (c.price - cost) / c.price;
  console.log(`${c.kind.toUpperCase()} ${c.slug} | ${c.name} | $${Number(pkg.priceUsd).toFixed(2)} -> $${c.price}` +
    (c.kind === 'swap' ? ` | offer ${pkg.supplierOfferId} -> ${c.offer} (cost $${cost})` : ` | cost $${cost}`) +
    ` | margin ${(margin*100).toFixed(1)}%`);
  if (APPLY) {
    await p.product.update({ where: { id: pkg.id }, data: {
      priceUsd: c.price,
      ...(c.kind === 'swap' ? { supplierOfferId: c.offer, costUsd: c.cost } : {}),
      lockedMarginPct: margin,
    }});
  }
}
console.log(APPLY ? 'APPLIED' : 'DRY RUN (add --apply)');
await p.$disconnect();
}
main();
