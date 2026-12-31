// Compare DB costs vs live B2G snapshot (data/b2g-costs-latest.json) for focus games.
// Read-only. Reports stale/missing costs.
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

  for (const [slug, lanes] of GAMES) {
    const g = await prisma.game.findUnique({ where: { slug } });
    if (!g) continue;
    const rows = await prisma.product.findMany({ where: { gameId: g.id, active: true } });
    let stale = 0, okCount = 0, noOffer = 0, missing = 0;
    console.log(`\n════ ${slug} ════`);
    for (const p of rows) {
      const spec = p.supplierOfferId;
      if (!spec) { noOffer++; continue; }
      const parts = spec.split('+').map(s => s.trim());
      let total = 0; let miss = false;
      for (const part of parts) {
        const m = part.match(/^(\d+)x(.+)$/);
        const qty = m ? parseInt(m[1]) : 1;
        const code = m ? m[2] : part;
        let price: number | undefined;
        for (const lane of lanes) { const v = maps.get(lane)?.get(code); if (v != null) { price = v; break; } }
        if (price == null) { console.log(`  MISSING ${p.name.padEnd(40)} part ${code} not on ${lanes.join('/')}`); miss = true; break; }
        total += price * qty;
      }
      if (miss) { missing++; continue; }
      const dbCost = p.costUsd == null ? null : Number(p.costUsd);
      if (dbCost == null || Math.abs(total - dbCost) > 0.005) {
        console.log(`  STALE   ${p.name.padEnd(40)} db $${dbCost ?? '?'} -> live $${total.toFixed(2)} (${spec})`);
        stale++;
      } else okCount++;
    }
    console.log(`  => ${okCount} current, ${stale} stale, ${missing} missing-on-b2g, ${noOffer} no-offer-id`);
  }
}
main().finally(() => prisma.$disconnect());
