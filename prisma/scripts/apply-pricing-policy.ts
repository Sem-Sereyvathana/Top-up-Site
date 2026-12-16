import { PrismaClient } from "@prisma/client";
import fs from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const PRIMARY = new Set(["kiraga", "moonmlbb", "pumakh", "sabaytopup"]);
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

type Offer = { label: string; price: number; soldOut: boolean };
type Page = { store: string; url: string; blocked: boolean; offers?: Offer[] };
type Product = {
  id: string; name: string; amount: number; bonus: number; priceUsd: number;
  costUsd: number | null; supplierOfferId: string | null;
  game: { slug: string; name: string; currencyName: string; supplierSlug: string | null };
};

function regionOf(value: string) {
  const s = value.toLowerCase();
  for (const x of ["kh", "sg", "my", "id", "indo", "ph", "vn", "tw", "br", "us", "global", "turkey", "ru", "eu", "bd", "pk", "mena", "latam", "cis"]) {
    if (new RegExp(`(?:^|[-_ /])${x}(?:$|[-_ /])`, "i").test(s)) return x === "indo" ? "id" : x;
  }
  return "default";
}
function categoryOf(label: string) {
  const s = label.toLowerCase();
  if (/first|recharge/.test(s)) return "first";
  if (/weekly|monthly|pass|membership|elite|bundle/.test(s)) return "pass";
  if (/gift|card|code/.test(s)) return "giftcard";
  return "currency";
}
function nums(label: string) { return [...label.matchAll(/\d[\d,]*/g)].map((m) => Number(m[0].replace(/,/g, ""))); }
function totalOf(label: string) { const n = nums(label); return n.length ? (n.length > 1 && /\+/.test(label) ? n[0] + n[1] : n[0]) : null; }
function currencyFamily(value: string) {
  const s = value.toLowerCase();
  if (/wow\s*coin/.test(s)) return "wow-coins";
  if (/\buc\b|unknown cash/.test(s)) return "uc";
  if (/diamond|\bdm\b|\bgem\b/.test(s)) return "diamonds";
  if (/\bbc\b|gold/.test(s)) return "bc-gold";
  if (/token/.test(s)) return "tokens";
  if (/cash/.test(s)) return "cash";
  if (/star/.test(s)) return "stars";
  if (/rp|riot point/.test(s)) return "rp";
  if (/vp|valorant/.test(s)) return "vp";
  if (/point/.test(s)) return "points";
  if (/zems?/.test(s)) return "zems";
  if (/coin/.test(s)) return "coins";
  return "unknown";
}
function gameAliases(p: Product) {
  const s = `${p.game.slug} ${p.game.name}`.toLowerCase();
  if (/magic[-_ ]?chess/.test(s)) return ["magic-chess", "magic chess"];
  if (/mobile[-_ ]?legends|mlbb/.test(s)) return ["mobile-legends", "mobile legends", "mlbb"];
  if (/free[-_ ]?fire/.test(s)) return ["free-fire", "free fire"];
  if (/pubg/.test(s)) return ["pubg"];
  if (/blood[-_ ]?strike/.test(s)) return ["blood-strike", "blood strike"];
  if (/honor[-_ ]?of[-_ ]?kings/.test(s)) return ["honor-of-kings", "honor of kings"];
  if (/genshin/.test(s)) return ["genshin"];
  if (/valorant/.test(s)) return ["valorant"];
  if (/crossfire/.test(s)) return ["crossfire"];
  if (/zepeto/.test(s)) return ["zepeto"];
  if (/where[-_ ]?winds/.test(s)) return ["where-winds", "where winds"];
  if (/telegram/.test(s)) return ["telegram"];
  return [p.game.slug.toLowerCase(), p.game.name.toLowerCase()];
}
function compatible(p: Product, page: Page) {
  const route = new URL(page.url).pathname.toLowerCase();
  return gameAliases(p).some((a) => route.includes(a.replace(/ /g, "-") ) || route.includes(a.replace(/ /g, "")));
}
function offerCurrency(label: string) { return currencyFamily(label); }
function productCurrency(p: Product) {
  const fromName = currencyFamily(p.name);
  return fromName === "unknown" ? currencyFamily(p.game.currencyName) : fromName;
}
function sameCurrency(p: Product, label: string) {
  const a = productCurrency(p), b = offerCurrency(label);
  // Unknown currency is not safe for automatic matching: passes and special
  // offers often contain numbers but no currency token, so numeric totals alone
  // can incorrectly pair unrelated products.
  return a !== "unknown" && b !== "unknown" && a === b;
}
function isBundle(label: string) { return /\+/.test(label); }
function exactSinglePrice(offers: Offer[], value: number) {
  return offers.find((o) => !o.soldOut && !isBundle(o.label) && nums(o.label).length === 1 && nums(o.label)[0] === value)?.price ?? null;
}

async function main() {
  const raw = JSON.parse(await fs.readFile(path.resolve(process.cwd(), "tmp-research", "competitor-prices.json"), "utf8")) as { records: Page[] };
  const pages = raw.records.filter((p) => !p.blocked && !/\/login|\/account|\/reseller|\/creator|oauth|google\/start|\/order/i.test(p.url));
  const products = await prisma.product.findMany({
    where: { supplierOfferId: { not: null }, game: { supplierSlug: { not: null } } },
    select: { id: true, name: true, amount: true, bonus: true, priceUsd: true, costUsd: true, supplierOfferId: true, active: true, game: { select: { slug: true, name: true, currencyName: true, supplierSlug: true } } },
  });
  const rows: any[] = [];

  for (const p of products) {
    if (/pubg.*wow|wow.*coin/i.test(`${p.game.slug} ${p.game.name} ${p.name}`)) {
      rows.push({ status: APPLY ? "closed" : "would-close", productId: p.id, game: p.game.slug, product: p.name, currentActive: p.active, reason: "PUBG WOW Coins discontinued" });
      if (APPLY && p.active) await prisma.product.update({ where: { id: p.id }, data: { active: false } });
      continue;
    }
    const sameGame = pages.filter((page) => compatible(p, page));
    const total = p.amount + p.bonus;
    const category = /first_top_up_bonus|first_recharge/i.test(`${p.name} ${p.supplierOfferId}`) ? "first" : categoryOf(p.name);
    const region = regionOf(`${p.game.slug} ${p.game.name} ${p.game.currencyName}`);
    const candidates = sameGame.flatMap((page) => (page.offers || []).filter((o) => {
      if (o.soldOut || !o.price || !sameCurrency(p, o.label) || categoryOf(o.label) !== category || regionOf(new URL(page.url).pathname) !== "default" && regionOf(new URL(page.url).pathname) !== region) return false;
      return totalOf(o.label) === total;
    }).map((o) => ({ ...o, store: page.store, url: page.url })));
    const primaryDirect = candidates.filter((o) => PRIMARY.has(o.store) && !isBundle(o.label));
    const sabayDirect = candidates.filter((o) => o.store === "sabaystore" && !isBundle(o.label));
    const direct = (primaryDirect.length ? primaryDirect : sabayDirect).sort((a, b) => a.price - b.price)[0];

    let target: number | null = null;
    let basis: any = null;
    if (direct) {
      const fromPrimary = PRIMARY.has(direct.store);
      target = r2(direct.price - (fromPrimary ? 0.01 : 0));
      basis = { type: fromPrimary ? "primary-direct" : "sabay-fallback", store: direct.store, url: direct.url, label: direct.label, price: direct.price };
    }
    else {
      const primaryBundles = candidates.filter((o) => PRIMARY.has(o.store) && isBundle(o.label));
      const sabayBundles = candidates.filter((o) => o.store === "sabaystore" && isBundle(o.label));
      const bundles = (primaryBundles.length ? primaryBundles : sabayBundles).sort((a, b) => a.price - b.price);
      for (const bundle of bundles) {
        const n = nums(bundle.label);
        if (n.length !== 2) continue;
        const pageOffers = sameGame.find((x) => x.url === bundle.url)?.offers || [];
        const a = exactSinglePrice(pageOffers, n[0]), b = exactSinglePrice(pageOffers, n[1]);
        if (a != null && b != null) {
          target = r2((a + b) / 2 - 0.01);
          basis = { type: PRIMARY.has(bundle.store) ? "primary-component-average" : "sabay-component-average", store: bundle.store, url: bundle.url, bundleLabel: bundle.label, bundlePrice: bundle.price, componentPrices: [a, b] };
          break;
        }
      }
    }
    if (target == null) { rows.push({ status: "manual-review", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, reason: "no exact primary match and no safe SabayStore fallback" }); continue; }
    const floor = p.costUsd == null ? null : r2(p.costUsd + 0.01);
    if (floor != null && target < floor) { rows.push({ status: "cost-protected", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, target, cost: p.costUsd, basis }); continue; }
    if (target === p.priceUsd) { rows.push({ status: "unchanged", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, target, basis }); continue; }
    if (APPLY) await prisma.product.update({ where: { id: p.id }, data: { priceUsd: target } });
    rows.push({ status: APPLY ? "applied" : "ready", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, target, cost: p.costUsd, basis });
  }
  const output = path.resolve(process.cwd(), "tmp-research", `pricing-policy-${APPLY ? "applied" : "dry-run"}.json`);
  await fs.writeFile(output, JSON.stringify({ generatedAt: new Date().toISOString(), apply: APPLY, rows }, null, 2));
  const counts = rows.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {} as Record<string, number>);
  console.log(JSON.stringify({ output, counts }, null, 2));
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
