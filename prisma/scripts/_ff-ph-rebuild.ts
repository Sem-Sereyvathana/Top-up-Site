// Free Fire Philippines rebuild on B2G (freefire_sgmy lane).
// Apply value-fixpoint logic: select diamond packages that cannot be beaten by ≤3-package stack.
//
// Usage: npx tsx prisma/scripts/_ff-ph-rebuild.ts            (dry run)
//        npx tsx prisma/scripts/_ff-ph-rebuild.ts --apply    (write)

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

// B2G live costs
const FF_SGMY: Record<string, number> = Object.fromEntries(productsOf('freefire_sgmy').map((p: any) => [p.code ?? p.product_code, p.price ?? p.sell_price]));

console.log('B2G freefire_sgmy offers:', Object.keys(FF_SGMY).length);
Object.entries(FF_SGMY).forEach(([code, cost]) => console.log(`  ${code} $${cost}`));

// Extract diamond packages by parsing code suffix: FREEFIRE_SGMY_<num>
const diamondOffers = Object.entries(FF_SGMY)
  .filter(([code]) => /^FREEFIRE_SGMY_\d+$/.test(code))
  .map(([code, cost]) => {
    const amount = parseInt(code.replace(/^FREEFIRE_SGMY_/, ''), 10);
    return { code, amount, cost };
  })
  .sort((a, b) => a.amount - b.amount);

console.log(`\nDiamond packages (${diamondOffers.length}):`);
diamondOffers.forEach(({ code, amount, cost }) => console.log(`  ${amount} diam: ${code} $${cost}`));

// Value-fixpoint: keep only diamonds that cannot be beaten by a stack of ≤3 cheaper diamonds
function isBeaten(target: { amount: number; cost: number }, all: typeof diamondOffers, maxStack: number = 3): boolean {
  // greedy: pick cheapest cost-per-diamond from all packages cheaper than target
  const cheaper = all.filter(x => x.cost < target.cost && x.amount < target.amount).sort((a, b) => a.cost / a.amount - b.cost / b.amount);
  if (cheaper.length === 0) return false;

  // greedy stack: pick up to maxStack packages to reach/exceed target.amount with min cost
  let stack = [];
  let totalAmount = 0;
  let totalCost = 0;
  for (const pkg of cheaper) {
    if (stack.length >= maxStack) break;
    stack.push(pkg);
    totalAmount += pkg.amount;
    totalCost += pkg.cost;
    if (totalAmount >= target.amount) return totalCost < target.cost; // beaten if cheaper
  }
  return false; // not enough in stack to beat target
}

const selected = diamondOffers.filter(d => !isBeaten(d, diamondOffers, 3));
console.log(`\nValue-fixpoint selected (${selected.length} packages):`);
selected.forEach(({ code, amount, cost }) => console.log(`  ${amount} diam: ${code} $${cost}`));

// Price rule: thin margin, matches KH-page style
function priceFor(cost: number): number {
  const pct = cost <= 2 ? 0.055 : cost <= 10 ? 0.03 : cost <= 50 ? 0.02 : 0.015;
  return Math.round(cost * (1 + pct) * 100) / 100;
}

// Memberships + passes from B2G (if they exist)
const passOffers: Array<[string, string]> = [
  ['Monthly Membership', 'UNGS_FFSG_Monthly'],
];

async function main() {
  console.log(APPLY ? '\n=== APPLY ===' : '\n=== DRY RUN (add --apply) ===');

  const g = await prisma.game.findFirst({ where: { slug: 'free-fire-philippines' } });
  if (!g) { console.log('free-fire-philippines NOT FOUND'); return; }

  // delete every existing product
  const existing = await prisma.product.findMany({ where: { gameId: g.id }, select: { id: true, name: true, supplierOfferId: true, active: true } });
  console.log(`\nDeleting ${existing.length} existing products:`);
  for (const p of existing) {
    console.log(`  [del] ${p.name} [${p.supplierOfferId}] active=${p.active}`);
    if (APPLY) await prisma.product.delete({ where: { id: p.id } });
  }

  // build from selected B2G packages
  console.log(`\nCreating ${selected.length} diamond packages + passes:`);
  let n = 0;
  for (const { code, amount, cost } of selected) {
    const name = `${amount} Diamonds`;
    console.log(`  [new] ${name} | ${code} | cost $${cost} | price $${priceFor(cost)}`);
    if (APPLY) await prisma.product.create({
      data: {
        gameId: g.id,
        name,
        amount,
        priceUsd: priceFor(cost),
        costUsd: cost,
        supplierOfferId: code,
        active: true,
        sortOrder: n,
      },
    });
    n++;
  }

  for (const [label, code] of passOffers) {
    const cost = FF_SGMY[code];
    if (!cost) { console.log(`  [skip] pass ${code} not in B2G`); continue; }
    console.log(`  [new] ${label} | ${code} | cost $${cost} | price $${priceFor(cost)}`);
    if (APPLY) await prisma.product.create({
      data: {
        gameId: g.id,
        name: label,
        amount: 0,
        priceUsd: priceFor(cost),
        costUsd: cost,
        supplierOfferId: code,
        active: true,
        sortOrder: n,
      },
    });
    n++;
  }

  console.log(`\n-> Total: ${n} packages`);
  await prisma.$disconnect();
}

main().catch(console.error);
