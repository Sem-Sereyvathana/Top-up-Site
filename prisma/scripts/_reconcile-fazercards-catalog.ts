import { PrismaClient } from "@prisma/client";
import { readOffers } from "../../lib/fazercards";
const p = new PrismaClient();
const robux = /roblox|robux/i;
const pass = /weekly|monthly|pass|membership|battle|elite|subscription|vip|level|card|deal|pack|bundle|premium|season/i;
(async () => {
  const games = await p.game.findMany({
    where: { active: true, supplierSlug: { not: null } },
    select: { id: true, slug: true, name: true, currencyName: true, supplierSlug: true },
    orderBy: { sortOrder: "asc" },
  });
  const report: any[] = [];
  for (const g of games) {
    let offers: Map<string, { cost: number; stock: number | null }>;
    try { offers = await readOffers(g.supplierSlug!, "topup"); }
    catch (e) { report.push({ slug: g.slug, name: g.name, supplier: g.supplierSlug, error: String(e) }); continue; }
    const products = await p.product.findMany({ where: { gameId: g.id }, select: { name: true, supplierOfferId: true, active: true, priceUsd: true } });
    const byOffer = new Map(products.filter(x => x.supplierOfferId).map(x => [x.supplierOfferId!, x]));
    const missing = [...offers.entries()].filter(([id]) => !byOffer.has(id)).map(([id, o]) => ({ offer: id, cost: o.cost, stock: o.stock, type: pass.test(id) ? "pass/special" : robux.test(g.slug + g.name) ? "robux" : "currency" }));
    const stale = products.filter(x => x.supplierOfferId && !offers.has(x.supplierOfferId)).map(x => ({ name: x.name, offer: x.supplierOfferId, active: x.active, price: x.priceUsd }));
    if (missing.length || stale.length) report.push({ slug: g.slug, name: g.name, currency: g.currencyName, supplier: g.supplierSlug, missing, stale });
  }
  console.log(JSON.stringify(report, null, 2));
  await p.$disconnect();
})().catch(e => { console.error(e); process.exitCode = 1; });
