// HOK final fixes (approved Dec 30 2026):
// 1. Double Token Lucky Bag $0.37 -> $0.35 (Kiraga match; 32% -> 28.6% margin, cost $0.25)
// 2. Revive 560 Tokens  (inactive, offer HOK_560)   -> $6.18 (Kiraga $6.19)
// 3. Revive 8360 Tokens (inactive, offer HOK_8360)  -> $87.87 (Kiraga $87.88)
// Costs refreshed to live B2G from screenshot: HOK_560 $5.92, HOK_8360 unknown -> fetch.
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
const prisma = new PrismaClient();
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const APPLY = process.argv.includes('--apply');

async function main() {
  // live B2G hok lane
  const env = fs.readFileSync('.env', 'utf8');
  const key = env.match(/BAY2GAME_API_KEY=(\S+)/)![1];
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const run = promisify(execFile);
  const { stdout } = await run('curl', ['-s', '--max-time', '25', `https://api.bay2game.com/api/products?api_key=${key}&game_code=hok`], { maxBuffer: 20 * 1024 * 1024 });
  const hokLane = new Map<string, number>();
  for (const p of JSON.parse(stdout).products || []) hokLane.set(p.product_code, p.sell_price);
  console.log('live hok lane:', hokLane.size, 'products');

  const g = await prisma.game.findUnique({ where: { slug: 'honor-of-kings' } });
  if (!g) return;

  // 1. Lucky Bag cut
  const lucky = await prisma.product.findFirst({ where: { gameId: g.id, name: 'Double Token Lucky Bag', active: true } });
  if (lucky) {
    const cost = hokLane.get('HOK_Double_Token_Lucky_Bag') ?? Number(lucky.costUsd);
    const price = 0.35;
    if (price >= cost * 1.01) {
      const margin = Math.round(((price - cost) / price) * 10000) / 10000;
      console.log(`HOK Double Token Lucky Bag $${lucky.priceUsd} -> $${price} | cost $${cost} | margin ${(margin * 100).toFixed(1)}%`);
      if (APPLY) await prisma.product.update({ where: { id: lucky.id }, data: { priceUsd: price, lockedMarginPct: margin, costUsd: cost } });
    } else console.log(`Lucky Bag cost-protected: $${price} < cost $${cost}`);
  } else console.log('no Lucky Bag row');

  // 2+3. Revive tokens
  for (const [name, offer, target] of [['560 Tokens', 'HOK_560', 6.18], ['8360 Tokens', 'HOK_8360', 87.87]] as Array<[string, string, number]>) {
    const p = await prisma.product.findFirst({ where: { gameId: g.id, name }, orderBy: { active: 'desc' } });
    if (!p) { console.log(`no row for ${name}`); continue; }
    const cost = hokLane.get(offer);
    if (cost == null) { console.log(`${name}: ${offer} not on live lane`); continue; }
    if (target < cost * 1.01) { console.log(`${name} cost-protected: $${target} < cost $${cost}`); continue; }
    const margin = Math.round(((target - cost) / target) * 10000) / 10000;
    console.log(`HOK REVIVE ${name.padEnd(14)} $${p.priceUsd} -> $${target} | cost $${cost} | margin ${(margin * 100).toFixed(1)}%${p.active ? ' (already active)' : ''}`);
    if (APPLY) await prisma.product.update({ where: { id: p.id }, data: { active: true, priceUsd: target, costUsd: cost, lockedMarginPct: margin } });
  }
  console.log(APPLY ? 'APPLIED' : 'DRY RUN (--apply to write)');
}
main().finally(() => prisma.$disconnect());
