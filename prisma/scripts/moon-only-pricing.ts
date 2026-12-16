import { PrismaClient } from "@prisma/client";
import fs from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
type Offer = { label: string; price: number; soldOut: boolean };
type Page = { store: string; url: string; blocked: boolean; offers?: Offer[] };
function nums(s: string) { return [...s.matchAll(/\d[\d,]*/g)].map((m) => Number(m[0].replace(/,/g, ""))); }
function total(s: string) { const n = nums(s); return n.length ? (n.length > 1 && /\+/.test(s) ? n[0] + n[1] : n[0]) : null; }
function currency(s: string) {
  s = s.toLowerCase();
  if (/diamond|\bdm\b|gem/.test(s)) return "diamonds";
  if (/\bbc\b|gold/.test(s)) return "bc";
  if (/\buc\b/.test(s)) return "uc";
  if (/coin/.test(s)) return "coins";
  if (/star/.test(s)) return "stars";
  if (/point/.test(s)) return "points";
  return "unknown";
}
function category(s: string) {
  s = s.toLowerCase();
  if (/weekly|monthly|pass|membership|elite|bundle/.test(s)) return "pass";
  if (/first|recharge/.test(s)) return "first";
  if (/gift|card|code/.test(s)) return "giftcard";
  return "currency";
}
function aliases(s: string) {
  s = s.toLowerCase();
  if (/mobile[-_ ]?legends|mlbb/.test(s)) return ["mobile-legends", "mobile legends", "mlbb"];
  if (/free[-_ ]?fire/.test(s)) return ["free-fire", "free fire"];
  if (/magic[-_ ]?chess/.test(s)) return ["magic-chess", "magic chess"];
  if (/blood[-_ ]?strike/.test(s)) return ["blood-strike", "blood strike"];
  if (/honor[-_ ]?of[-_ ]?kings/.test(s)) return ["honor-of-kings", "honor of kings"];
  if (/zepeto/.test(s)) return ["zepeto"];
  if (/crossfire/.test(s)) return ["crossfire"];
  if (/genshin/.test(s)) return ["genshin"];
  return [s];
}
function gamePage(p: any, page: Page) { const route = new URL(page.url).pathname.toLowerCase(); return aliases(`${p.game.slug} ${p.game.name}`).some((a) => route.includes(a.replace(/ /g, "-") ) || route.includes(a.replace(/ /g, ""))); }
function region(s: string) {
  s = s.toLowerCase();
  for (const x of ["kh", "sg", "my", "id", "ph", "vn", "tw", "us", "br", "global"]) if (new RegExp(`(?:^|[-_ /])${x}(?:$|[-_ /])`).test(s)) return x;
  return "default";
}
function regionCompatible(p: any, page: Page) {
  const pr = region(`${p.game.slug} ${p.game.name}`), rr = region(new URL(page.url).pathname);
  return pr === "default" || rr === "default" || pr === rr;
}
function usable(o: Offer, p: any) { return !o.soldOut && o.price > 0 && currency(o.label) !== "unknown" && currency(o.label) === currency(p.name + " " + p.game.currencyName) && category(o.label) === category(p.name); }
async function main() {
  const raw = JSON.parse(await fs.readFile(path.resolve(process.cwd(), "tmp-research", "competitor-prices.json"), "utf8")) as { records: Page[] };
  const pages = raw.records.filter((p) => p.store === "moonmlbb" && !p.blocked && p.offers?.length && !/\/login|\/account|\/order/i.test(p.url));
  const products = await prisma.product.findMany({ where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } }, select: { id: true, name: true, amount: true, bonus: true, priceUsd: true, costUsd: true, game: { select: { slug: true, name: true, currencyName: true } } } });
  const rows: any[] = [];
  for (const p of products) {
    const pp = pages.filter((x) => gamePage(p, x) && regionCompatible(p, x));
    if (!pp.length) { rows.push({ status: "no-common-moon-game", productId: p.id, game: p.game.slug, product: p.name }); continue; }
    const want = p.amount + p.bonus, cat = category(p.name), cur = currency(p.name + " " + p.game.currencyName);
    const offers = pp.flatMap((page) => (page.offers || []).filter((o) => usable(o, p) && category(o.label) === cat && currency(o.label) === cur).map((o) => ({ ...o, url: page.url })));
    const exact = offers.filter((o) => total(o.label) === want).sort((a, b) => a.price - b.price)[0];
    let target: number | null = null, basis: any;
    if (exact) { target = r2(exact.price - 0.02); basis = { type: "exact", moonPrice: exact.price, label: exact.label, url: exact.url }; }
    else {
      const singles = offers.filter((o) => !/\+/.test(o.label)).sort((a, b) => (total(a.label)! - want) - (total(b.label)! - want));
      const lower = singles.filter((o) => (total(o.label) || 0) < want).sort((a, b) => (total(b.label)! - total(a.label)!))[0];
      const upper = singles.filter((o) => (total(o.label) || 0) > want).sort((a, b) => (total(a.label)! - total(b.label)!))[0];
      if (lower && upper) { target = r2((lower.price + upper.price) / 2 - 0.01); basis = { type: "average-neighbours", lower: { total: total(lower.label), price: lower.price, label: lower.label }, upper: { total: total(upper.label), price: upper.price, label: upper.label } }; }
    }
    if (target == null) { rows.push({ status: "no-matching-moon-product", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd }); continue; }
    const floor = p.costUsd == null ? null : r2(p.costUsd + 0.01);
    if (target >= p.priceUsd) { rows.push({ status: "already-cheaper", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, target, basis }); continue; }
    if (floor != null && target < floor) { rows.push({ status: "cost-protected", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, target, cost: p.costUsd, basis }); continue; }
    if (APPLY) await prisma.product.update({ where: { id: p.id }, data: { priceUsd: target } });
    rows.push({ status: APPLY ? "applied" : "ready", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, target, basis });
  }
  const output = path.resolve(process.cwd(), "tmp-research", `moon-only-pricing-${APPLY ? "applied" : "dry-run"}.json`);
  await fs.writeFile(output, JSON.stringify({ generatedAt: new Date().toISOString(), apply: APPLY, rows }, null, 2));
  console.log(JSON.stringify({ output, counts: rows.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {} as Record<string, number>) }, null, 2));
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
