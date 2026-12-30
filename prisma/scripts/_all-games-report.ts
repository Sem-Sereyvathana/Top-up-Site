// ALL-Kiraga-games beat report: for every Kiraga page we carry, check every
// non-multiplier offer against our best active product (unit match + kind).
// Verdicts: BEAT / OVER / NOT-CARRIED. Read-only.
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
const prisma = new PrismaClient();

const MAP: Record<string, string> = {
  'mobile-legends-kh': 'mobile-legends-kh',
  'mobile-legends-indonesia': 'mobile-legends-indonesia',
  'mobile-legends-singapore': 'mobile-legends-singapore',
  'mobile-legends-philippines': 'mobile-legends-philippines',
  'free-fire-kh': 'free-fire-kh',
  'free-fire-indonesia': 'free-fire-indonesia',
  'free-fire-vietnam': 'free-fire-vietnam',
  'honor-of-kings': 'honor-of-kings',
  'valorant-kh': 'valorant-kh',
  'zepeto': 'zepeto',
  'pubg-mobile-auto': 'pubg-mobile-auto',
  'delta-force': 'delta-force',
  'blood-strike': 'blood-strike',
  'honkai-star-rail-global': 'honkai-star-rail-global',
  'genshin-impact-global': 'genshin-impact-global',
  'magic-chess-go-go-kh': 'magic-chess-go-go-kh',
};

function unitsOf(name: string): number {
  const m = name.match(/([0-9][0-9,]*)/);
  return m ? Number(m[1].replace(/,/g, '')) : 0;
}
function kindOf(name: string): string {
  if (/weekly\s*lite/i.test(name)) return 'weekly-lite';
  if (/weekly/i.test(name)) return 'weekly';
  if (/monthly/i.test(name)) return 'monthly';
  if (/pass|card|membership|vip|bundle|deal|pack|box|reward|special|welkin|blessing/i.test(name)) return 'pass';
  return 'units';
}

async function main() {
  const kiraga = JSON.parse(fs.readFileSync('data/kiraga-prices-latest.json', 'utf8'));
  const summary: string[] = [];
  for (const [slug, key] of Object.entries(MAP)) {
    const offers = kiraga.games[key];
    if (!offers) continue;
    const g = await prisma.game.findUnique({ where: { slug } });
    if (!g) { summary.push(`${slug}: NOT IN DB`); continue; }
    const ours = await prisma.product.findMany({ where: { gameId: g.id, active: true } });

    let beat = 0, lost = 0;
    const over: string[] = [], missing: string[] = [];
    for (const o of offers) {
      const mult = /\bx[2-5]\b/i.test(o.label) || /copy/i.test(o.label);
      const oU = unitsOf(o.label);
      const oK = kindOf(o.label);
      const oTxt = o.label.toLowerCase();
      const bonusMatch = oTxt.match(/(\d+)\s*\+\s*(\d+)/);
      const cands = ours.filter(p => {
        const pTxt = p.name.toLowerCase();
        if (bonusMatch) return pTxt.includes(`${bonusMatch[1]} + ${bonusMatch[2]}`);
        if (kindOf(p.name) !== oK) return false;
        if (oK === 'pass') return pTxt.replace(/[^a-z]/g, '').slice(0, 6) === oTxt.replace(/[^a-z]/g, '').slice(0, 6);
        return (p.amount ?? unitsOf(p.name)) === oU;
      });
      if (!cands.length) { if (!mult) missing.push(`${o.label} ($${o.price})`); continue; }
      const best = Math.min(...cands.map(c => Number(c.priceUsd)));
      if (best <= o.price + 0.004) beat++;
      else { lost++; over.push(`${o.label} kira $${o.price} vs ours $${best.toFixed(2)}`); }
    }
    summary.push(`${slug}: ${beat} beat, ${lost} over${over.length ? ' [' + over.join('; ') + ']' : ''}${missing.length ? ', missing: ' + missing.join(', ') : ''}`);
  }
  console.log(summary.join('\n'));
}
main().finally(() => prisma.$disconnect());
