import { PrismaClient } from '@prisma/client';

async function main() {
  const p = new PrismaClient();

  // ── A: 16 profitable reprices (kira + 0.01), lockedMarginPct recomputed ──
  const REPRICES: Array<{ slug: string; name: string; price: number }> = [
    { slug: 'honor-of-kings', name: '80 Tokens', price: 0.86 },
    { slug: 'pubg-mobile-auto', name: '60 UC', price: 0.91 },
    { slug: 'pubg-mobile-auto', name: '325 UC', price: 4.58 },
    { slug: 'pubg-mobile-auto', name: '8100 UC', price: 91.78 },
    { slug: 'pubg-mobile-auto', name: '60 WOW Coins', price: 0.92 },
    { slug: 'pubg-mobile-auto', name: '8100 WOW Coins', price: 91.78 },
    { slug: 'valorant-kh', name: '475 VP', price: 4.71 },
    { slug: 'valorant-kh', name: '1000 VP', price: 9.42 },
    { slug: 'valorant-kh', name: '2050 VP', price: 18.82 },
    { slug: 'valorant-kh', name: '3650 VP', price: 32.95 },
    { slug: 'valorant-kh', name: '5350 VP', price: 47.07 },
    { slug: 'valorant-kh', name: '11000 VP', price: 94.14 },
    { slug: 'free-fire-indonesia', name: '50 Diamonds', price: 0.43 },
    { slug: 'free-fire-indonesia', name: '355 Diamonds', price: 2.62 },
    { slug: 'free-fire-indonesia', name: '720 Diamonds', price: 5.25 },
    { slug: 'free-fire-indonesia', name: '1450 Diamonds', price: 10.49 },
    { slug: 'free-fire-indonesia', name: '2180 Diamonds', price: 15.72 },
    { slug: 'free-fire-indonesia', name: '3640 Diamonds', price: 26.19 },
    { slug: 'blood-strike', name: '51 BC', price: 0.42 },
    { slug: 'free-fire-kh', name: '100 Diamonds', price: 0.89 },
  ];

  let n = 0;
  for (const r of REPRICES) {
    const game = await p.game.findUnique({ where: { slug: r.slug }, select: { id: true } });
    if (!game) { console.log('SKIP no game ' + r.slug); continue; }
    const pkg = await p.product.findFirst({ where: { gameId: game.id, name: r.name, active: true } });
    if (!pkg) { console.log('SKIP no pkg ' + r.slug + ' | ' + r.name); continue; }
    const cost = Number(pkg.costUsd ?? 0);
    if (cost <= 0) { console.log('SKIP no cost ' + r.slug + ' | ' + r.name); continue; }
    if (r.price <= cost) { console.log('SKIP LOSS ' + r.slug + ' | ' + r.name + ' price ' + r.price + ' <= cost ' + cost); continue; }
    const margin = (r.price - cost) / r.price;
    await p.product.update({ where: { id: pkg.id }, data: { priceUsd: r.price, lockedMarginPct: margin } });
    console.log(`REPRICE ${r.slug} | ${r.name} | $${Number(pkg.priceUsd).toFixed(2)} -> $${r.price.toFixed(2)} | cost $${cost.toFixed(2)} | margin ${(margin * 100).toFixed(1)}%`);
    n++;
  }

  // ── B: hide 9 bad-value packages (all zero order history, better-value alternatives exist) ──
  const HIDE: Array<{ slug: string; names: string[] }> = [
    { slug: 'zepeto', names: ['29 ZEMS', '60 ZEMS', '196 ZEMS', '21000 Coins', '38900 Coins', '62800 Coins', '234000 Coins'] },
    { slug: 'free-fire-kh', names: ['25 Diamonds'] },
  ];
  for (const h of HIDE) {
    const game = await p.game.findUnique({ where: { slug: h.slug }, select: { id: true } });
    if (!game) continue;
    for (const name of h.names) {
      const pkg = await p.product.findFirst({
        where: { gameId: game.id, name, active: true },
        include: { _count: { select: { orders: true, orderItems: true } } },
      });
      if (!pkg) { console.log('HIDE MISS ' + h.slug + ' | ' + name); continue; }
      if (pkg._count.orders + pkg._count.orderItems > 0) { console.log('HIDE SKIP history ' + h.slug + ' | ' + name); continue; }
      await p.product.update({ where: { id: pkg.id }, data: { active: false } });
      console.log(`HIDE ${h.slug} | ${name} (was $${Number(pkg.priceUsd).toFixed(2)})`);
    }
  }

  console.log(`DONE: ${n} reprices, hides applied`);
  await p.$disconnect();
}
main();
