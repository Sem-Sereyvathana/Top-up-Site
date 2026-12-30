// Focus-game fixes (approved 2026-12-30):
// 1. HOK: Honor Point Value Pack $0.37->0.35, Standard Purchase Rebate $0.37->0.35,
//    Premium Purchase Rebate $1.31->1.23 (all vs Kiraga).
// 2. FF-KH: revive Weekly/Monthly/Weekly Lite Membership x1 + 25 Diamonds + 2180 Diamonds
//    (Kiraga-matched prices; memberships at Kiraga price exactly, diamonds at kira-0.01).
// 3. MLBB-KH: revive Weekly Pass X1 (user note: no x2-x5 multipliers needed — users scale x1)
//    + 1049 Diamond combo.
// NOT reviving x2-x5 multiplier packs anywhere (user: users can just scale x1).
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

async function main() {
  // --- 1. HOK price fixes ---
  const hok = await prisma.game.findUnique({ where: { slug: 'honor-of-kings' } });
  const hokFixes: Array<[string, number]> = [
    ['Honor Point Value Pack', 0.35],
    ['Standard Purchase Rebate Pack', 0.35],
    ['Premium Purchase Rebate Pack', 1.23],
  ];
  for (const [name, target] of hokFixes) {
    const p = await prisma.product.findFirst({ where: { gameId: hok!.id, name, active: true } });
    if (!p) { console.log('HOK skip: no row', name); continue; }
    const margin = Math.round(((target - Number(p.costUsd)) / target) * 10000) / 10000;
    console.log(`HOK ${p.name.padEnd(34)} $${p.priceUsd} -> $${target} | margin ${(margin * 100).toFixed(1)}%`);
    await prisma.product.update({ where: { id: p.id }, data: { priceUsd: target, lockedMarginPct: margin } });
  }

  // --- 2. FF-KH revivals (x1 only) ---
  const ff = await prisma.game.findUnique({ where: { slug: 'free-fire-kh' } });
  const ffItems: Array<{ name: string; offer?: string; price?: number }> = [
    { name: 'Weekly Membership', offer: 'weekly_membership', price: 1.59 },
    { name: 'Monthly Membership', offer: 'monthly_membership', price: 7.59 },
    { name: 'Weekly Lite Membership', offer: 'weekly_lite', price: 0.35 },
    { name: '25 Diamonds', price: 0.30 },
    { name: '2180 Diamonds', price: 18.49 },
  ];
  for (const it of ffItems) {
    const where: any = { gameId: ff!.id, name: it.name };
    const p = await prisma.product.findFirst({ where, orderBy: { active: 'desc' } });
    if (!p) { console.log(`FF-KH ADD-MISSING ${it.name} — no row exists, needs catalog add (skipped)`); continue; }
    if (p.active) { console.log(`FF-KH already active: ${it.name}`); continue; }
    const cost = p.costUsd == null ? null : Number(p.costUsd);
    // diamonds get kira-0.01; memberships copy kira exactly
    const isMembership = /membership/i.test(it.name);
    const price = r2(isMembership ? it.price! : it.price! - 0.01);
    if (cost != null && price < cost * 1.01) { console.log(`FF-KH COST-PROTECTED ${it.name}: $${price} < cost $${cost}`); continue; }
    const margin = cost ? Math.round(((price - cost) / price) * 10000) / 10000 : null;
    console.log(`FF-KH REVIVE ${p.name.padEnd(30)} $${p.priceUsd} -> $${price} (was inactive)${margin != null ? ` | margin ${(margin * 100).toFixed(1)}%` : ''}`);
    await prisma.product.update({ where: { id: p.id }, data: { active: true, priceUsd: price, ...(margin != null ? { lockedMarginPct: margin } : {}) } });
  }

  // --- 3. MLBB-KH revivals ---
  const ml = await prisma.game.findUnique({ where: { slug: 'mobile-legends-kh' } });
  const mlItems: Array<{ name: string; price: number }> = [
    { name: 'Weekly Pass', price: 1.67 }, // our own current price already < Kiraga X1 1.68
    { name: '1049 Diamond', price: 15.44 }, // combo, kira 15.45 -> beat by 0.01
  ];
  for (const it of mlItems) {
    const p = await prisma.product.findFirst({ where: { gameId: ml!.id, name: it.name }, orderBy: { active: 'desc' } });
    if (!p) { console.log(`MLBB ADD-MISSING ${it.name}`); continue; }
    if (p.active) { console.log(`MLBB already active: ${it.name}`); continue; }
    const cost = p.costUsd == null ? null : Number(p.costUsd);
    if (cost != null && it.price < cost * 1.01) { console.log(`MLBB COST-PROTECTED ${it.name}`); continue; }
    const margin = cost ? Math.round(((it.price - cost) / it.price) * 10000) / 10000 : null;
    console.log(`MLBB REVIVE ${p.name.padEnd(30)} $${p.priceUsd} -> $${it.price}${margin != null ? ` | margin ${(margin * 100).toFixed(1)}%` : ''}`);
    await prisma.product.update({ where: { id: p.id }, data: { active: true, priceUsd: it.price, ...(margin != null ? { lockedMarginPct: margin } : {}) } });
  }
  console.log('done');
}
main().finally(() => prisma.$disconnect());
