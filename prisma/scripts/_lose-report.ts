// Definitive "what Kiraga offers do we not beat" report for the 4 focus games.
// For each Kiraga offer: find our product with the same unit size (same lane).
// Verdict: BEAT (we're <= kira), OVER (we're > kira), MISSING (we don't carry it).
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
const prisma = new PrismaClient();

const MAP: Record<string, string> = {
  'mobile-legends-kh': 'mobile-legends-kh',
  'free-fire-kh': 'free-fire-kh',
  'valorant-kh': 'valorant-kh',
  'honor-of-kings': 'honor-of-kings',
};

function unitsOf(name: string): number {
  const m = name.match(/([0-9][0-9,]*)/);
  return m ? Number(m[1].replace(/,/g, '')) : 0;
}
function kindOf(name: string): string {
  if (/weekly\s*lite/i.test(name)) return 'weekly-lite';
  if (/weekly/i.test(name)) return 'weekly';
  if (/monthly/i.test(name)) return 'monthly';
  if (/pass|card|membership|vip|bundle|deal|pack|box|reward|special/i.test(name)) return 'pass';
  return 'units';
}

async function main() {
  const kiraga = JSON.parse(fs.readFileSync('data/kiraga-prices-latest.json', 'utf8'));
  for (const [slug, key] of Object.entries(MAP)) {
    const g = await prisma.game.findUnique({ where: { slug } });
    if (!g) continue;
    const ours = await prisma.product.findMany({ where: { gameId: g.id, active: true } });
    const offers = kiraga.games[key] ?? [];

    const over: string[] = [], missing: string[] = [], beaten = { n: 0 };
    for (const o of offers) {
      const oU = unitsOf(o.label);
      const oK = kindOf(o.label);
      const oTxt = o.label.toLowerCase();
      // multiplier copies x2..x5 and *Copy duplicates are intentionally not carried
      const mult = /\bx[2-5]\b/i.test(o.label) || /copy/i.test(o.label);
      // find our candidates: same magnitude + same kind, same bonus text when present
      const bonusMatch = oTxt.match(/(\d+)\s*\+\s*(\d+)/);
      const cands = ours.filter(p => {
        const pTxt = p.name.toLowerCase();
        if (bonusMatch) return pTxt.includes(`${bonusMatch[1]} + ${bonusMatch[2]}`) || pTxt.includes(`${bonusMatch[1]} + ${bonusMatch[2]} diamond`);
        if (kindOf(p.name) !== oK) return false;
        if (oK === 'pass') return pTxt.replace(/\s|\d|\$/g, '').slice(0, 8) === oTxt.replace(/\s|\d|\$/g, '').slice(0, 8);
        return (p.amount ?? unitsOf(p.name)) === oU;
      });
      if (!cands.length) {
        if (!mult) missing.push(`${o.label} ($${o.price})`);
        continue;
      }
      const best = Math.min(...cands.map(c => Number(c.priceUsd)));
      if (best <= o.price + 0.004) beaten.n++;
      else over.push(`${o.label} — kira $${o.price} vs ours $${best.toFixed(2)} (${cands[0].name})`);
    }
    console.log(`\n════ ${slug} ════`);
    console.log(`  beaten/equal: ${beaten.n}`);
    if (over.length) { console.log('  WE LOSE:'); for (const x of over) console.log('    ' + x); }
    if (missing.length) { console.log('  NOT CARRIED (non-multiplier):'); for (const x of missing) console.log('    ' + x); }
  }
}
main().finally(() => prisma.$disconnect());
