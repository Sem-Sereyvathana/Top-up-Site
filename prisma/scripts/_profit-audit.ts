import { PrismaClient } from "@prisma/client";
import { partsFor, readOffers } from "../../lib/fazercards";
const p = new PrismaClient();
const robux = /roblox|robux/i;
async function main() {
  const products = await p.product.findMany({
    where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } },
    select: { name: true, priceUsd: true, supplierOfferId: true, stock: true, game: { select: { name: true, slug: true, currencyName: true, supplierSlug: true } } },
  });
  const cache = new Map<string, Map<string, { cost: number; stock: number | null }>>();
  const rows: {game:string;name:string;price:number;cost:number;profit:number;margin:number;available:boolean}[] = [];
  const missing: string[] = [];
  const failedCategories: string[] = [];
  let skippedRobux = 0;
  for (const product of products) {
    const g = product.game;
    if (robux.test(`${g.slug} ${g.name} ${g.currencyName}`)) { skippedRobux++; continue; }
    const category = g.supplierSlug!;
    if (!cache.has(category)) {
      try { cache.set(category, await readOffers(category, "topup")); }
      catch (e) { failedCategories.push(`${category}: ${e instanceof Error ? e.message : String(e)}`); cache.set(category, new Map()); }
    }
    const offers = cache.get(category)!;
    if (failedCategories.some((x) => x.startsWith(`${category}:`))) { missing.push(`${g.name} — all products (category ${category} unavailable)`); continue; }
    let cost = 0; let ok = true;
    try {
      for (const part of partsFor(category, product.supplierOfferId!)) {
        if (part.kind !== "topup") continue;
        const o = offers.get(part.offerId);
        if (!o) { ok = false; break; }
        cost += o.cost;
      }
    } catch { ok = false; }
    if (!ok) { missing.push(`${g.name} — ${product.name}`); continue; }
    const profit = product.priceUsd - cost;
    rows.push({ game: g.name, name: product.name, price: product.priceUsd, cost, profit, margin: product.priceUsd ? profit / product.priceUsd * 100 : 0, available: product.stock === null || product.stock > 0 });
  }
  const avg = (xs:number[]) => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : 0;
  const profits = rows.map(x=>x.profit).sort((a,b)=>a-b);
  const available = rows.filter(x=>x.available);
  const avProf = avg(rows.map(x=>x.profit));
  const avMargin = avg(rows.map(x=>x.margin));
  const avAvail = avg(available.map(x=>x.profit));
  const med = profits.length ? profits[Math.floor(profits.length/2)] : 0;
  console.log(JSON.stringify({summary:{supplierLinkedNonRobux:rows.length,available:available.length,closedOrOutOfStock:rows.length-available.length,averageGrossProfitUsd:avProf,medianGrossProfitUsd:med,averageGrossMarginPercent:avMargin,averageAvailableGrossProfitUsd:avAvail,totalGrossProfitIfOneOfEachUsd:rows.reduce((s,x)=>s+x.profit,0),missingCostProducts:missing.length,failedCategories,skippedRobux},lowest:rows.slice().sort((a,b)=>a.profit-b.profit).slice(0,15),highest:rows.slice().sort((a,b)=>b.profit-a.profit).slice(0,10),missing},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>p.$disconnect());
