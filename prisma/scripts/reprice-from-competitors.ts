import { PrismaClient } from "@prisma/client";
import fs from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const EXCLUDED = /roblox|robux|minecraft/i;
const NON_SABAY = new Set(["kiraga", "moonmlbb", "pumakh", "sabaytopup"]);
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

type Page = { store: string; url: string; blocked: boolean; text: string; offers?: { label: string; price: number; soldOut: boolean }[] };
type Offer = { store: string; url: string; gameKey: string; region: string; category: string; total: number; firstTopUp: boolean; price: number; label: string };
type Product = { id: string; name: string; amount: number; bonus: number; priceUsd: number; costUsd: number | null; supplierOfferId: string | null; game: { slug: string; name: string; currencyName: string; supplierSlug: string | null } };

function gameKey(slug: string, name: string) {
  return `${slug} ${name}`.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function regionOf(value: string) {
  const s = value.toLowerCase();
  for (const x of ["kh", "sg", "my", "id", "indo", "ph", "vn", "tw", "br", "us", "global", "turkey", "ru", "eu", "bd", "pk", "mena", "latam", "cis"]) if (new RegExp(`(?:^|[-_ /])${x}(?:$|[-_ /])`, "i").test(s)) return x === "indo" ? "id" : x;
  return "default";
}
function categoryOf(label: string) {
  const s = label.toLowerCase();
  if (/first|recharge/.test(s)) return "first";
  if (/weekly|monthly|pass|membership|elite|bundle/.test(s)) return "pass";
  if (/gift|card|code/.test(s)) return "giftcard";
  return "currency";
}
function totalOf(label: string) {
  const nums = [...label.matchAll(/\d[\d,]*/g)].map((m) => Number(m[0].replace(/,/g, "")));
  if (!nums.length) return null;
  return nums.length > 1 && /\+/.test(label) ? nums[0] + nums[1] : nums[0];
}
function offersFromPage(page: Page): Offer[] {
  const out: Offer[] = [];
  for (const card of page.offers || []) {
    if (card.soldOut || !card.price || card.price > 1000) continue;
    const label = card.label.replace(/\s+/g, " ").trim();
    if (!/(?:\d|weekly|monthly|pass|bundle|membership|diamond|coin|point|credit|uc|rp|bc|star|gem|cash|token|card)/i.test(label)) continue;
    const total = totalOf(label);
    if (total === null) continue;
    const urlPart = new URL(page.url).pathname;
    out.push({ store: page.store, url: page.url, gameKey: urlPart, region: regionOf(urlPart), category: categoryOf(label), total, firstTopUp: categoryOf(label) === "first", price: r2(card.price), label });
  }
  return out;
}
function productCategory(p: Product) {
  const s = `${p.name} ${p.supplierOfferId || ""}`.toLowerCase();
  if (/first_top_up_bonus|first_recharge/.test(s)) return "first";
  if (/weekly|monthly|pass|membership|elite|bundle/.test(s)) return "pass";
  if (/gift|card|code/.test(s) || p.supplierOfferId?.includes(":")) return "giftcard";
  return "currency";
}
function currencyFamily(value: string) {
  const s = value.toLowerCase();
  if (/wow\s*coin/.test(s)) return "wow-coins";
  if (/\buc\b|unknown cash/.test(s)) return "uc";
  if (/diamond|\bdm\b|\bgem\b/.test(s)) return "diamonds";
  if (/\bbc\b|gold/.test(s)) return "bc-gold";
  if (/token/.test(s)) return "tokens";
  if (/coin/.test(s)) return "coins";
  if (/cash/.test(s)) return "cash";
  if (/star/.test(s)) return "stars";
  if (/rp|riot point/.test(s)) return "rp";
  if (/vp|valorant/.test(s)) return "vp";
  if (/point/.test(s)) return "points";
  if (/zems?/.test(s)) return "zems";
  return "unknown";
}
function productCurrency(p: Product) {
  const fromName = currencyFamily(p.name);
  // Product names distinguish separate supplier products (for example WOW
  // Coins vs UC and ZEMS vs Coins). Only fall back to the game's default when
  // the product name contains no recognizable currency.
  return fromName === "unknown" || fromName === "coins" && !/coin/i.test(p.name) ? currencyFamily(p.game.currencyName) : fromName;
}
function offerCurrency(label: string) { return currencyFamily(label); }
function productRegion(p: Product) { return regionOf(`${p.game.slug} ${p.game.name} ${p.game.currencyName}`); }
function gameAliases(p: Product) {
  const s = `${p.game.slug} ${p.game.name}`.toLowerCase();
  if (/magic[-_ ]?chess/.test(s)) return ["magic chess", "magic-chess"];
  if (/mobile[-_ ]?legends|mlbb/.test(s)) return ["mobile legends", "mobile-legends", "mlbb"];
  if (/free[-_ ]?fire/.test(s)) return ["free fire", "free-fire"];
  if (/pubg/.test(s)) return ["pubg"];
  if (/blood[-_ ]?strike/.test(s)) return ["blood strike", "blood-strike"];
  if (/honor[-_ ]?of[-_ ]?kings/.test(s)) return ["honor of kings", "honor-of-kings"];
  if (/genshin/.test(s)) return ["genshin"];
  if (/valorant/.test(s)) return ["valorant"];
  if (/crossfire/.test(s)) return ["crossfire"];
  if (/zepeto/.test(s)) return ["zepeto"];
  if (/where[-_ ]?winds/.test(s)) return ["where winds", "where-winds"];
  if (/telegram/.test(s)) return ["telegram"];
  return [p.game.slug.toLowerCase(), p.game.name.toLowerCase()];
}
function compatibleGame(p: Product, page: Page) {
  const route = new URL(page.url).pathname.toLowerCase();
  const aliases = gameAliases(p);
  // Product routes are authoritative. Page body text includes global navigation
  // links for many unrelated games and must not be used for identity matching.
  return aliases.some((alias) => route.includes(alias.replace(/ /g, "-")) || route.includes(alias.replace(/ /g, "")));
}
async function main() {
  const input = path.resolve(process.cwd(), "tmp-research", "competitor-prices.json");
  const raw = JSON.parse(await fs.readFile(input, "utf8")) as { records: Page[] };
  const pages = raw.records.filter((p) => !p.blocked && !/\/login|\/account|\/reseller|\/creator|oauth|google\/start|\/order/i.test(p.url));
  const offers = pages.flatMap(offersFromPage);
  const products = await prisma.product.findMany({ where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } }, select: { id: true, name: true, amount: true, bonus: true, priceUsd: true, costUsd: true, supplierOfferId: true, game: { select: { slug: true, name: true, currencyName: true, supplierSlug: true } } } });
  const rows: any[] = [];
  for (const p of products) {
    if (EXCLUDED.test(`${p.game.slug} ${p.game.name} ${p.game.currencyName} ${p.name}`)) { rows.push({ status: "excluded", game: p.game.slug, product: p.name, reason: "Roblox/Robux/Minecraft" }); continue; }
    const total = p.amount + p.bonus;
    const category = productCategory(p);
    const region = productRegion(p);
    const currency = productCurrency(p);
    const sameGamePages = pages.filter((page) => compatibleGame(p, page));
    const allSameGameOffers = offers.filter((o) => sameGamePages.some((page) => page.url === o.url) && o.total === total && o.category === category && (o.region === region || o.region === "default"));
    const currencyMismatches = allSameGameOffers.filter((o) => offerCurrency(o.label) !== "unknown" && currency !== "unknown" && offerCurrency(o.label) !== currency);
    const relevant = allSameGameOffers.filter((o) => offerCurrency(o.label) === currency || offerCurrency(o.label) === "unknown" || currency === "unknown");
    const nonSabay = relevant.filter((o) => NON_SABAY.has(o.store));
    const sabay = relevant.filter((o) => o.store === "sabaystore");
    const gameHasNonSabay = pages.some((page) => NON_SABAY.has(page.store) && compatibleGame(p, page));
    const candidates = gameHasNonSabay ? nonSabay : sabay;
    const best = candidates.sort((a, b) => a.price - b.price)[0];
    if (!best) {
      rows.push({ status: currencyMismatches.length ? "manual-review" : "skipped", game: p.game.slug, product: p.name, currentPrice: p.priceUsd, reason: currencyMismatches.length ? "same total/category found with different currency" : (gameHasNonSabay ? "no exact total/category/currency competitor match" : "no SabayStore match"), productCurrency: currency, mismatches: currencyMismatches.slice(0, 10).map((o) => ({ store: o.store, url: o.url, label: o.label, price: o.price, currency: offerCurrency(o.label) })) });
      continue;
    }
    const target = gameHasNonSabay ? r2(best.price - 0.01) : best.price;
    const min = p.costUsd == null ? null : r2(p.costUsd + 0.01);
    if (min != null && target < min) { rows.push({ status: "cost-protected", game: p.game.slug, product: p.name, currentPrice: p.priceUsd, target, cost: p.costUsd, competitor: best.store, reason: "target below supplier cost floor" }); continue; }
    const row = { status: target === p.priceUsd ? "unchanged" : "ready", game: p.game.slug, productId: p.id, product: p.name, total, category, currentPrice: p.priceUsd, target, competitor: best.store, competitorUrl: best.url, competitorLabel: best.label, competitorPrice: best.price, cost: p.costUsd };
    if (APPLY && row.status === "ready") { await prisma.product.update({ where: { id: p.id }, data: { priceUsd: target } }); row.status = "applied"; }
    rows.push(row);
  }
  const output = path.resolve(process.cwd(), "tmp-research", `repricing-${APPLY ? "applied" : "dry-run"}.json`);
  await fs.writeFile(output, JSON.stringify({ generatedAt: new Date().toISOString(), apply: APPLY, rows }, null, 2));
  const counts = rows.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {} as Record<string, number>);
  console.log(JSON.stringify({ output, counts }, null, 2));
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
