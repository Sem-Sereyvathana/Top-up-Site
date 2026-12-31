// Migrate telegram from FazerCards to B2G
// 1. Update telegram game supplierSlug to "telegram"
// 2. Update product supplierOfferId to map to B2G telegram offers
// 3. Strategy: match by name pattern (Stars count, Premium months)

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';

const prisma = new PrismaClient();
const APPLY = process.argv.includes('--apply');

for (const line of (fs.readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}

async function main() {
  // Load B2G telegram data
  const b2gData = JSON.parse(fs.readFileSync('data/b2g-costs-latest.json', 'utf8'));
  const b2gTelegram = (b2gData.games || {}).telegram || [];

  if (b2gTelegram.length === 0) {
    console.log('ERROR: No telegram data in b2g-costs-latest.json. Run _b2g-fetch.ts telegram first.');
    process.exit(1);
  }

  console.log(`\n=== Telegram B2G Migration ===`);
  console.log(`B2G telegram has ${b2gTelegram.length} products`);

  // Current telegram products
  const starsProdcts = await prisma.product.findMany({
    where: { game: { slug: 'telegram-stars' }, active: true },
    select: { id: true, name: true, supplierOfferId: true, priceUsd: true },
    orderBy: { name: 'asc' }
  });

  const premiumProducts = await prisma.product.findMany({
    where: { game: { slug: 'telegram-premium' }, active: true },
    select: { id: true, name: true, supplierOfferId: true, priceUsd: true },
    orderBy: { name: 'asc' }
  });

  console.log(`\nCurrent: ${starsProdcts.length} Stars products, ${premiumProducts.length} Premium products`);

  // Build mappings
  const starsMap = new Map(b2gTelegram
    .filter((p: any) => /Stars/i.test(p.name))
    .map((p: any) => {
      const m = p.name.match(/(\d+)\s*Stars/i);
      return m ? [Number(m[1]), p.code] : null;
    })
    .filter(Boolean) as [number, string][]);

  const premiumMap = new Map(b2gTelegram
    .filter((p: any) => /Premium/i.test(p.name))
    .map((p: any) => {
      const m = p.name.match(/(\d+)\s*Months/i);
      return m ? [Number(m[1]), p.code] : null;
    })
    .filter(Boolean) as [number, string][]);

  console.log(`\nB2G mappings:`);
  console.log(`  Stars: ${Array.from(starsMap.keys()).sort((a, b) => a - b).join(', ')}`);
  console.log(`  Premium: ${Array.from(premiumMap.keys()).sort((a, b) => a - b).join(', ')}`);

  // Plan updates for each product
  const starsUpdates: Array<{ id: string; name: string; oldId: string | null; newId: string | null }> = [];
  const premiumUpdates: Array<{ id: string; name: string; oldId: string | null; newId: string | null }> = [];

  for (const p of starsProdcts) {
    const m = p.name.match(/(\d+)\s*Stars/i);
    if (!m) {
      console.log(`⚠ Stars product not parseable: ${p.name}`);
      continue;
    }
    const amount = Number(m[1]);
    const newId = starsMap.get(amount);
    if (!newId) {
      console.log(`⚠ No B2G equivalent for: ${p.name}`);
      starsUpdates.push({ id: p.id, name: p.name, oldId: p.supplierOfferId, newId: null });
    } else {
      starsUpdates.push({ id: p.id, name: p.name, oldId: p.supplierOfferId, newId });
    }
  }

  for (const p of premiumProducts) {
    const m = p.name.match(/(\d+)\s*months/i);
    if (!m) {
      console.log(`⚠ Premium product not parseable: ${p.name}`);
      continue;
    }
    const months = Number(m[1]);
    const newId = premiumMap.get(months);
    if (!newId) {
      console.log(`⚠ No B2G equivalent for: ${p.name}`);
      premiumUpdates.push({ id: p.id, name: p.name, oldId: p.supplierOfferId, newId: null });
    } else {
      premiumUpdates.push({ id: p.id, name: p.name, oldId: p.supplierOfferId, newId });
    }
  }

  console.log(`\n=== Planned Updates ===`);
  console.log(`\nStars (${starsUpdates.length}):`);
  for (const u of starsUpdates) {
    console.log(`  ${u.name}: ${u.oldId} → ${u.newId ?? '(no B2G equivalent)'}`);
  }

  console.log(`\nPremium (${premiumUpdates.length}):`);
  for (const u of premiumUpdates) {
    console.log(`  ${u.name}: ${u.oldId} → ${u.newId ?? '(no B2G equivalent)'}`);
  }

  const noBg2Count = [...starsUpdates, ...premiumUpdates].filter(u => !u.newId).length;
  if (noBg2Count > 0) {
    console.log(`\n⚠ ${noBg2Count} products have no B2G equivalent and will be DEACTIVATED.`);
    console.log(`(User rule: no game top-up should use FazerCards)`);
  }

  if (!APPLY) {
    console.log(`\nDry run. Use --apply to execute.`);
    return;
  }

  console.log(`\n=== APPLYING ===`);

  // Update games
  const starGame = await prisma.game.findFirst({ where: { slug: 'telegram-stars' } });
  const premGame = await prisma.game.findFirst({ where: { slug: 'telegram-premium' } });

  if (starGame) {
    await prisma.game.update({ where: { id: starGame.id }, data: { supplierSlug: 'telegram' } });
    console.log(`Updated telegram-stars game: supplierSlug = "telegram"`);
  }
  if (premGame) {
    await prisma.game.update({ where: { id: premGame.id }, data: { supplierSlug: 'telegram' } });
    console.log(`Updated telegram-premium game: supplierSlug = "telegram"`);
  }

  // Update products with B2G equivalents; deactivate those without
  for (const u of starsUpdates) {
    if (u.newId) {
      await prisma.product.update({ where: { id: u.id }, data: { supplierOfferId: u.newId } });
      console.log(`  ✓ ${u.name}: ${u.oldId} → ${u.newId}`);
    } else {
      await prisma.product.update({ where: { id: u.id }, data: { active: false } });
      console.log(`  × ${u.name}: deactivated (no B2G equivalent)`);
    }
  }

  for (const u of premiumUpdates) {
    if (u.newId) {
      await prisma.product.update({ where: { id: u.id }, data: { supplierOfferId: u.newId } });
      console.log(`  ✓ ${u.name}: ${u.oldId} → ${u.newId}`);
    } else {
      await prisma.product.update({ where: { id: u.id }, data: { active: false } });
      console.log(`  × ${u.name}: deactivated (no B2G equivalent)`);
    }
  }

  console.log(`\nAPPLIED`);
}

main().finally(() => prisma.$disconnect());
