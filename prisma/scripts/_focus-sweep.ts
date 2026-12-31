// Deep focus sweep: MLBB-KH, FF-KH, Valorant-KH, HOK vs fresh Kiraga.
// Exact units match; prints EVERY product with its Kiraga counterpart and
// verdict, plus cost/margin. Read-only. Also flags Kiraga offers we DON'T have.
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
const prisma = new PrismaClient();
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const MAP: Record<string, string> = {
  'mobile-legends-kh': 'mobile-legends-kh',
  'free-fire-kh': 'free-fire-kh',
  'valorant-kh': 'valorant-kh',
  'honor-of-kings': 'honor-of-kings',
};

function unitsOf(name: string, amount: number, bonus: number): number {
  const m = name.match(/([0-9][0-9,]*)\s*(?:\+\s*([0-9][0-9,]*))?/);
  if (!m) return amount + bonus;
  return Number(m[1].replace(/,/g, '')) + (m[2] ? Number(m[2].replace(/,/g, '')) : 0);
}
function currencyLabel(name: string): string {
  return name.replace(/^[^A-Za-z]*(?:[0-9][0-9,]*)(?:\s*\+\s*[0-9][0-9,]*)?\s*/i, '').trim().toLowerCase();
}

async function main() {
  const kiraga = JSON.parse(fs.readFileSync('data/kiraga-prices-latest.json', 'utf8'));
  for (const [slug, key] of Object.entries(MAP)) {
    const offers = kiraga.games[key] ?? [];
    const g = await prisma.game.findUnique({ where: { slug } });
    if (!g) { console.log('no game', slug); continue; }
    const products = await prisma.product.findMany({ where: { gameId: g.id, active: true }, orderBy: { sortOrder: 'asc' } });

    console.log(`\n════ ${slug} — ours vs Kiraga ════`);
    const matchedKira = new Set<number>();
    for (const p of products) {
      const u = unitsOf(p.name, p.amount ?? 0, p.bonus ?? 0);
      const label = currencyLabel(p.name);
      // exact units match only; collect all candidates for ambiguity flag
      const cands = offers.map((o, i) => ({ o, i })).filter(({ o }) => {
        const oU = unitsOf(o.label, 0, 0);
        const oL = currencyLabel(o.label);
        return oU === u && (oL === label || oL.includes(label) || label.includes(oL));
      });
      const margin = p.costUsd ? ((p.priceUsd - p.costUsd) / p.priceUsd * 100).toFixed(0) : '?';
      if (!cands.length) {
        console.log(`  ${p.name.padEnd(44)} ours $${p.priceUsd.toFixed(2).padStart(7)} | NO KIRAGA MATCH | m ${margin}%`);
        continue;
      }
      const best = cands.sort((a, b) => a.o.price - b.o.price)[0];
      for (const c of cands) matchedKira.add(c.i);
      const tag = p.priceUsd <= best.o.price + 0.004 ? 'OK' : 'OVER';
      const amb = cands.length > 1 ? ` [AMBIG:${cands.length}]` : '';
      console.log(`  ${p.name.padEnd(44)} ours $${p.priceUsd.toFixed(2).padStart(7)} | kira $${best.o.price.toFixed(2).padStart(7)} | ${tag}${amb} | m ${margin}%`);
    }
    // Kiraga offers we don't carry
    const missing = offers.filter((_, i) => !matchedKira.has(i));
    if (missing.length) {
      console.log(`  ── Kiraga has, we don't (${missing.length}) ──`);
      for (const m of missing) console.log(`     ${m.label.padEnd(44)} kira $${m.price.toFixed(2)}`);
    }
  }
}
main().finally(() => prisma.$disconnect());
