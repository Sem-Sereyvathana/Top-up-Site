// Apply live B2G costs: update costUsd to live values for all stale rows in
// focus games (MLBB-KH). FF-KH membership/diamond lanes need offer-id remap —
// printed separately, not auto-applied. Re-locks margins to keep current
// priceUsd (margin = (price - newCost)/price).
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
const prisma = new PrismaClient();

const GAMES: Array<[string, string[]]> = [
  ['mobile-legends-kh', ['mlbb', 'mlbb_ph', 'mlbb_sgmy']],
  ['free-fire-kh', ['freefire_kh']],
  ['valorant-kh', ['valorant_kh']],
  ['honor-of-kings', ['hok']],
];

async function main() {
  const snap = JSON.parse(fs.readFileSync('data/b2g-costs-latest.json', 'utf8'));
  const maps = new Map<string, Map<string, number>>();
  for (const [gc, list] of Object.entries(snap.games))
    maps.set(gc, new Map((list as any[]).map(x => [x.code, x.price])));

  let n = 0;
  for (const [slug, lanes] of GAMES) {
    const g = await prisma.game.findUnique({ where: { slug } });
    if (!g) continue;
    const rows = await prisma.product.findMany({ where: { gameId: g.id, active: true } });
    for (const p of rows) {
      const spec = p.supplierOfferId;
      if (!spec) continue;
      const parts = spec.split('+').map(s => s.trim());
      let total = 0; let miss = false;
      for (const part of parts) {
        const m = part.match(/^(\d+)x(.+)$/);
        const qty = m ? parseInt(m[1]) : 1;
        const code = m ? m[2] : part;
        let price: number | undefined;
        for (const lane of lanes) { const v = maps.get(lane)?.get(code); if (v != null) { price = v; break; } }
        if (price == null) { miss = true; break; }
        total += price * qty;
      }
      if (miss) continue;
      const dbCost = p.costUsd == null ? null : Number(p.costUsd);
      if (dbCost != null && Math.abs(total - dbCost) <= 0.005) continue;
      const price = Number(p.priceUsd);
      const margin = Math.round(((price - total) / price) * 10000) / 10000;
      console.log(`${slug.padEnd(20)} ${p.name.padEnd(40)} cost $${dbCost ?? '?'} -> $${total.toFixed(2)} | margin ${(margin * 100).toFixed(1)}%${total > price ? '  *** UNDERWATER ***' : ''}`);
      await prisma.product.update({ where: { id: p.id }, data: { costUsd: Math.round(total * 100) / 100, lockedMarginPct: margin } });
      n++;
    }
  }
  console.log(`\nupdated ${n} costs`);
}
main().finally(() => prisma.$disconnect());
