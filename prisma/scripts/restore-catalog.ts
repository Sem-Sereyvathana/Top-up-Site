/**
 * Restores the production catalog from the Dec 2026 DB-wipe backups.
 *
 * Sources (all read-only snapshots, no live supplier calls):
 *  - tmp-scripts/restore-games.json      game definitions (transcript-recovered)
 *  - tmp-scripts/restore-products.json   packages (product-backup.json + prisma/scripts)
 *
 * Non-destructive:
 *  - upserts games by slug, products by (gameId, supplierOfferId | name)
 *  - never touches orders, users, settings (beyond seed), or Telegram data
 *
 * Usage:
 *   npx tsx tmp-scripts/restore-catalog.ts           (dry run)
 *   npx tsx tmp-scripts/restore-catalog.ts --apply
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");

const r2 = (n: number) => Math.round(n * 100) / 100;

function loadJson(name: string): any {
  return JSON.parse(readFileSync(path.join(process.cwd(), "tmp-scripts", name), "utf8"));
}

async function main() {
  const games: Record<string, any> = loadJson("restore-games.json");
  const products: Record<string, any[]> = loadJson("restore-products.json");

  const mode = APPLY ? "APPLY" : "DRY";
  console.log(`${mode}: restoring ${Object.keys(games).length} games`);

  for (const [slug, g] of Object.entries(games)) {
    const rows = products[slug] ?? [];
    const demo = !!g._demoSeed;
    const data = {
      slug,
      name: g.name || slug,
      publisher: g.publisher ?? null,
      description: g.description ?? null,
      imageUrl:
        g.imageUrl ||
        "https://res.cloudinary.com/sharustore/image/upload/f_auto,q_auto,c_limit,w_2000/v1793171100/sharustore/migrated/d7e37d585d8ccf949f7b.webp",
      bannerUrl: g.bannerUrl ?? null,
      currencyName: g.currencyName || "",
      uidLabel: g.uidLabel || "Player ID",
      uidExample: g.uidExample ?? null,
      featured: !!g.featured && !demo,
      active: !demo,
      sortOrder: typeof g.sortOrder === "number" ? g.sortOrder : 100,
      supplierSlug: g.supplierSlug ?? null,
    };
    if (!data.currencyName) continue; // skip alias records without currency
    console.log(`${mode} game ${slug} (${data.name}) — ${rows.length} packages`);
    if (!APPLY) continue;

    const game = await prisma.game.upsert({ where: { slug }, update: data, create: data });

    for (let i = 0; i < rows.length; i++) {
      const p = rows[i];
      const cost = p.costUsd != null ? Number(p.costUsd) : null;
      const price =
        p.priceUsd != null && p.priceUsd > 0
          ? Number(p.priceUsd)
          : cost != null && cost > 0
            ? r2(cost * (p.markup ?? 1.15))
            : 0;
      if (!p.name || price <= 0) {
        console.log(`  SKIP ${p.name ?? p.supplierOfferId} (no price)`);
        continue;
      }
      const pdata = {
        name: p.name,
        amount: Number(p.amount ?? 0),
        bonus: Number(p.bonus ?? 0),
        priceUsd: price,
        priceKhr: p.priceKhr != null ? Number(p.priceKhr) : null,
        costUsd: cost,
        badge: p.badge ?? null,
        imageUrl: p.imageUrl ?? null,
        active: p.active !== false,
        stock: p.stock != null ? Number(p.stock) : null,
        supplierOfferId: p.supplierOfferId ?? null,
        sortOrder: i,
      };
      // Match: prefer supplierOfferId, then exact name within the game
      const existing = p.supplierOfferId
        ? await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId: p.supplierOfferId }, select: { id: true } })
        : null;
      if (existing) {
        await prisma.product.update({ where: { id: existing.id }, data: pdata });
      } else {
        const byName = await prisma.product.findFirst({ where: { gameId: game.id, name: p.name }, select: { id: true } });
        if (byName) await prisma.product.update({ where: { id: byName.id }, data: pdata });
        else await prisma.product.create({ data: { ...pdata, gameId: game.id } });
      }
    }
  }

  if (APPLY) {
    // Robux stock: the store sold from an owned pool. Recreate at zero so the
    // admin can top it up from the Robux Send flow.
    await prisma.robuxStock.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1, totalRobux: 0, reservedRobux: 0 },
    });
  }

  console.log(`${mode} complete.`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
