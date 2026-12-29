import { PrismaClient } from '@prisma/client';
const snap = require('../../data/kiraga-prices-latest.json');
async function main() {
const p = new PrismaClient();
const RE = /pass|weekly|monthly|membership|elite|bundle|twilight|lite|deal|card/i;

// Our packages
const pkgs = await p.product.findMany({
  where: { active: true, OR: [{ name: { contains: 'Pass' } }, { name: { contains: 'Weekly' } }, { name: { contains: 'Monthly' } }, { name: { contains: 'Membership' } }, { name: { contains: 'Bundle' } }, { name: { contains: 'Twilight' } }, { name: { contains: 'Elite' } }, { name: { contains: 'Lite' } }, { name: { contains: 'Deal' } }, { name: { contains: 'Card' } }] },
  include: { game: { select: { slug: true } } },
});

// Kiraga pass offers, normalized: strip copy/BR suffixes, dedupe by (normLabel) keeping min price
const kiraga: Record<string, Record<string, number>> = {};
for (const [slug, offers] of Object.entries(snap.games) as [string, any[]][]) {
  for (const o of offers) {
    if (!RE.test(o.label)) continue;
    let norm = o.label.toLowerCase().replace(/mobilelegends br .*|mobile legends br .*|copy$/i, '').trim();
    if (/passe semanal|passagem/i.test(o.label)) continue; // BR Portuguese variants — same product, higher price
    const m = norm.match(/x\s*(\d)$/); // keep multipliers
    kiraga[slug] = kiraga[slug] || {};
    const k = norm;
    kiraga[slug][k] = Math.min(kiraga[slug][k] ?? Infinity, o.price);
  }
}
// print kiraga base (x1 only)
console.log('--- kiraga base pass prices (x1 / single) ---');
for (const [slug, m] of Object.entries(kiraga)) {
  const singles = Object.entries(m).filter(([k]) => !/x\s*\d$/.test(k));
  console.log(slug + ': ' + singles.map(([k, v]) => k + '=$' + v.toFixed(2)).join(', '));
}
await p.$disconnect();
}
main();
