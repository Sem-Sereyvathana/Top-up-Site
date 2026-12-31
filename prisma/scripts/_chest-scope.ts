// Read-only: classify which products would get a generated chest logo.
// Currency packages -> include. Passes/memberships/VIP/Roblox/accounts -> exclude.
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
for (const line of (require('fs').readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}

const EXCLUDE = /pass|membership|vip|welkin|blessing|twilight|weekly|monthly|subscription|roblox|robux|prime|account|top up bonus|bonus|gift\s?card/i;

async function main() {
  const products = await prisma.product.findMany({
    where: { active: true },
    select: { name: true, game: { select: { name: true, slug: true } } },
    orderBy: [{ game: { name: 'asc' } }, { name: 'asc' }],
  });

  const byGame = new Map<string, string[]>();
  let total = 0;
  for (const p of products) {
    const g = p.game?.name ?? '?';
    if (EXCLUDE.test(p.name)) continue;
    // keep only numeric-amount-looking packages
    const label = p.name.replace(/\s*\+\s*\d+\s*(?:diamonds?|gems?|coins?|uc|vp|bc|cash|gold|tokens?)/i, m => m.match(/\+\s*\d+/)![0]);
    const m = label.match(/^([\d,.]+(?:\s*\+\s*[\d,.]+)?)/);
    if (!m) continue;
    if (!byGame.has(g)) byGame.set(g, []);
    byGame.get(g)!.push(p.name);
    total++;
  }

  for (const [g, names] of byGame) {
    console.log(`\n== ${g} (${names.length}) ==`);
    console.log('   ' + names.join(' | '));
  }
  console.log(`\nTOTAL candidates: ${total}`);
}
main().finally(() => prisma.$disconnect());
