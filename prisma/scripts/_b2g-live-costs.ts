// Live B2G cost check for focus games: fetches current sell_price for every
// active product's supplierOfferId (and combo parts) in MLBB-KH, FF-KH,
// Valorant-KH, HOK. Reports stale/missing costs vs DB. Read-only.
import { PrismaClient } from '@prisma/client';
import { b2gProducts } from '../../lib/bay2game';
// load .env manually (tsx standalone scripts don't auto-load it)
import fs from 'node:fs';
for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}
const prisma = new PrismaClient();

const GAMES: Array<[string, string]> = [
  ['mobile-legends-kh', 'mlbb'],
  ['mobile-legends-kh', 'mlbb_ph'],
  ['mobile-legends-kh', 'mlbb_sgmy'],
  ['free-fire-kh', 'freefire_kh'],
  ['valorant-kh', 'valorant_kh'],
  ['honor-of-kings', 'hok'],
];

async function main() {
  // build live cost map per game code
  const live = new Map<string, Map<string, number>>();
  for (const [, gc] of GAMES) {
    try {
      const list = await b2gProducts(gc);
      live.set(gc, new Map(list.map(x => [x.product_code, x.sell_price])));
      console.log(`[live] ${gc}: ${list.length} products`);
    } catch (e: any) {
      console.log(`[live] ${gc}: FAILED ${e.message}`);
      live.set(gc, new Map());
    }
    await new Promise(r => setTimeout(r, 400));
  }

  for (const [slug] of GAMES) {
    const g = await prisma.game.findUnique({ where: { slug } });
    if (!g) continue;
    const rows = await prisma.product.findMany({ where: { gameId: g.id, active: true } });
    console.log(`\n════ ${slug} — DB cost vs live B2G ════`);
    for (const p of rows) {
      const spec = p.supplierOfferId;
      if (!spec) { console.log(`  ${p.name.padEnd(42)} no offer id`); continue; }
      // expand combo spec like 3xMLBB_165+MLBB_PH_5
      const parts = spec.split('+').map(s => s.trim());
      let total = 0; let missing = false;
      for (const part of parts) {
        const m = part.match(/^(\d+)x(.+)$/);
        const qty = m ? parseInt(m[1]) : 1;
        const code = m ? m[2] : part;
        // try each game code's map (parts may span lanes e.g. mlbb + mlbb_ph)
        let price: number | undefined;
        for (const map of live.values()) { const v = map.get(code); if (v != null) { price = v; break; } }
        if (price == null) { missing = true; console.log(`  ${p.name.padEnd(42)} part ${code} NOT ON B2G`); break; }
        total += price * qty;
      }
      if (missing) continue;
      const dbCost = p.costUsd == null ? null : Number(p.costUsd);
      const diff = dbCost == null ? '' : (Math.abs(total - dbCost) <= 0.005 ? '' : ` | STALE db $${dbCost.toFixed(2)} -> live $${total.toFixed(2)}`);
      console.log(`  ${p.name.padEnd(42)} offer ${spec.padEnd(30)} live cost $${total.toFixed(2)}${diff}`);
    }
  }
}
main().finally(() => prisma.$disconnect());
