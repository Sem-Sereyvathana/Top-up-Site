import { PrismaClient } from "@prisma/client";
import fs from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
// Price sync must not deactivate catalog products. Keep cleanup opt-in.
const CLOSE_UNPROFITABLE = process.argv.includes("--close-unprofitable");
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
type Offer = { label: string; price: number; soldOut: boolean };
type Page = { store: string; url: string; blocked: boolean; offers?: Offer[] };

function numbers(s: string) { return [...s.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0])); }
function integerAmounts(s: string) { return numbers(s).filter(Number.isInteger); }
function deliveredTotal(s: string) { const n = integerAmounts(s); return n.length ? (n.length > 1 && /\+/.test(s) ? n[0] + n[1] : n[0]) : null; }
function currency(s: string) {
  s = s.toLowerCase();
  if (/genesis|oneiric|crystal|diamond|\bdm\b|gem/.test(s)) return "currency-diamonds";
  if (/\bbc\b|gold/.test(s)) return "currency-bc";
  if (/\buc\b/.test(s)) return "currency-uc";
  if (/wow\s*coin/.test(s)) return "currency-wow";
  if (/coin/.test(s)) return "currency-coins";
  if (/star/.test(s)) return "currency-stars";
  if (/point|rp|vp|token|core|cash|zems?/.test(s)) return "currency-specific";
  return "unknown";
}
function kind(s: string) {
  s = s.toLowerCase();
  if (/first\s*(top.?up|purchase)|first\s*recharge|first.?top.?up/i.test(s)) return "first-topup";
  if (/gift.?card|gift card|code|minecraft|robux|roblox|telegram/i.test(s)) return "excluded";
  if (/deal\b/.test(s)) return "deal";
  if (currency(s) !== "unknown") return "currency";
  return "named";
}
function regionOf(s: string) {
  s = s.toLowerCase();
  for (const x of ["kh", "sg", "my", "id", "ph", "vn", "tw", "us", "br", "global", "turkey", "ru", "eu", "bd", "pk", "mena", "latam", "cis"]) {
    if (new RegExp(`(?:^|[-_ /])${x}(?:$|[-_ /])`).test(s)) return x;
  }
  return "default";
}
function gameAliases(s: string) {
  s = s.toLowerCase();
  if (/mobile[-_ ]?legends|mlbb/.test(s)) return ["mobile-legends"];
  if (/free[-_ ]?fire/.test(s)) return ["free-fire"];
  if (/magic[-_ ]?chess/.test(s)) return ["magic-chess-go-go"];
  if (/blood[-_ ]?strike/.test(s)) return ["blood-strike"];
  if (/honor[-_ ]?of[-_ ]?kings/.test(s)) return ["honor-of-kings"];
  if (/pubg/.test(s)) return ["pubg"];
  if (/honkai[-_ ]?impact/.test(s)) return ["honkai-impact"];
  if (/honkai[-_ ]?star/.test(s)) return ["honkai-star"];
  if (/8[-_ ]?ball/.test(s)) return ["8-ball-pool"];
  if (/growtopia/.test(s)) return ["growtopia"];
  if (/sausage/.test(s)) return ["sausage-man"];
  if (/genshin/.test(s)) return ["genshin-impact"];
  if (/valorant/.test(s)) return ["valorant"];
  if (/wild[-_ ]?rift/.test(s)) return ["wild-rift"];
  if (/delta[-_ ]?force/.test(s)) return ["delta-force"];
  if (/league[-_ ]?of[-_ ]?legends/.test(s)) return ["league-of-legends"];
  if (/stumble/.test(s)) return ["stumble-guys"];
  if (/zepeto/.test(s)) return ["zepeto"];
  return [s.replace(/[^a-z0-9]+/g, "-")];
}
function isFreeFireLevelUpPackage(p: any): boolean {
  return p.game.slug === "free-fire-level-up-pass" && /^level\s*up\s*package\b/i.test(String(p.name || ""));
}
function pageFor(p: any, page: Page) {
  const route = new URL(page.url).pathname.toLowerCase();
  if (p.game.slug === "free-fire-level-up-pass") {
    // The special SabayStore page is only for Level Up Package - Level X.
    // Passes and memberships belong to the normal Free Fire KH/MY/SG page.
    return isFreeFireLevelUpPackage(p)
      ? route.includes("free-fire-level-up-pass")
      : route.includes("free-fire-my-sg") || route.includes("free-fire-kh");
  }
  return gameAliases(`${p.game.slug} ${p.game.name}`).some((a) => route.includes(a));
}
function regionCompatible(p: any, page: Page) {
  const route = new URL(page.url).pathname.toLowerCase();
  if (p.game.slug === "free-fire-level-up-pass") {
    // This catalog is a mixed page: only Level Up Packages use the special
    // page; all ordinary passes use the normal KH/MY/SG Free Fire route.
    if (isFreeFireLevelUpPackage(p)) return route.includes("free-fire-level-up-pass");
    return route.includes("free-fire-my-sg") || route.includes("free-fire-kh");
  }
  const a = regionOf(`${p.game.slug} ${p.game.name}`);
  const b = regionOf(route);
  // A regional product may only use the matching SabayStore server page.
  // Region-neutral catalog entries can use the game's default page.
  return a === "default" ? b === "default" : a === b;
}
function normalizedName(s: string) {
  return s.toLowerCase().replace(/[·:()'’]/g, " ").replace(/\s+/g, " ").trim();
}
function namedIdentity(s: string) {
  let n = normalizedName(s);
  n = n.replace(/\s*x\s*\d+/g, "").replace(/\s+/g, " ").trim();
  const aliases: [RegExp, string][] = [
    [/^weekly( pass| membership)?$/, "weekly-standard"],
    [/^weekly diamond pass$/, "weekly-standard"],
    [/^monthly( pass| membership)?$/, "monthly-standard"],
    [/^twighlight pass$|^twilight pass$|^twilight$/, "twilight-pass"],
    [/^weekly elite( pack)?$/, "weekly-elite"],
    [/^monthly elite( pack)?$/, "monthly-elite"],
    [/^level up( pass| package)?\s*[-·]?\s*level\s*\d+$/, "level-up-level"],
    [/^season pass$/, "season-pass"],
    [/^strike pass elite$/, "strike-pass-elite"],
    [/^strike pass premium$/, "strike-pass-premium"],
    [/^blessing of the welkin moon$/, "welkin-moon"],
    [/^express supply pass$/, "express-supply-pass"],
  ];
  for (const [re, value] of aliases) if (re.test(n)) return value;
  return n.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
const NAMED_PACKAGE = /first[_ -]?top|first[_ -]?recharge|pass|membership|level|deal|pack|bundle|season|elite|prime|weekly|monthly|bp\s*card|special|operations|warfare|premium|battle|lucky|scratch|golden|materials|emblem|purchase|coda/i;

function productKind(p: any) {
  // Classify from the product label only. The game's currencyName is a
  // fallback for display, not evidence that a pass or bundle is currency.
  const label = String(p.name || "");
  if (/first\s*(top.?up|purchase)|first\s*recharge|first.?top.?up/i.test(label)) return "first-topup";
  if (/gift.?card|gift card|code|minecraft|robux|roblox|telegram/i.test(label)) return "excluded";
  if (NAMED_PACKAGE.test(label) || /\+/.test(label) && /\b(?:gems?|tokens?|coins?|cash|diamonds?|crystals?|shards?)\b/i.test(label)) return "named";
  return currency(label) === "unknown" ? "named" : "currency";
}
function productCurrency(p: any) { return currency(String(p.name || "")); }
function isBloodStrikeDeal(p: any) { return p.game.slug === "blood-strike" && /\d+\.\d+\s*deal\b/i.test(p.name); }
function compatibleOffer(p: any, offer: Offer) {
  const pk = productKind(p), ok = kind(offer.label);
  if (pk === "currency" && ok === "currency") return productCurrency(p) !== "unknown" && productCurrency(p) === currency(offer.label) && deliveredTotal(p.name) === deliveredTotal(offer.label);
  if (pk === "named" && ok === "named") {
    // Named products must be the same normalized product identity. Do not
    // equate weekly, elite, monthly, twilight, or other different benefits.
    return namedIdentity(p.name) === namedIdentity(offer.label);
  }
  return false;
}

async function main() {
  const raw = JSON.parse(await fs.readFile(path.resolve(process.cwd(), "tmp-research", "competitor-prices.json"), "utf8")) as { records: Page[] };
  const pages = raw.records.filter((p) => p.store === "sabaystore" && !p.blocked && p.offers?.length && !/\/login|\/account|\/order|\/reseller|\/creator/i.test(p.url));
  const products = await prisma.product.findMany({ where: { supplierOfferId: { not: null }, game: { supplierSlug: { not: null } } }, select: { id: true, name: true, amount: true, bonus: true, priceUsd: true, costUsd: true, active: true, game: { select: { slug: true, name: true, currencyName: true } } } });
  const rows: any[] = [];
  for (const p of products) {
    if (isBloodStrikeDeal(p)) {
      rows.push({ status: APPLY ? "closed-deal" : "would-close-deal", productId: p.id, game: p.game.slug, product: p.name, reason: "Numeric DEAL package excluded by policy" });
      if (APPLY && CLOSE_UNPROFITABLE && p.active) await prisma.product.update({ where: { id: p.id }, data: { active: false } });
      continue;
    }
    const pk = productKind(p);
    if (pk === "excluded") { rows.push({ status: "excluded", productId: p.id, game: p.game.slug, product: p.name }); continue; }
    if (pk === "first-topup") { rows.push({ status: "first-topup-kept", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd }); continue; }
    const matches = pages.filter((page) => pageFor(p, page) && regionCompatible(p, page)).flatMap((page) => (page.offers || []).filter((o) => compatibleOffer(p, o)).map((o) => ({ ...o, url: page.url })));
    const best = matches.sort((a, b) => a.price - b.price)[0];
    if (!best) { rows.push({ status: "manual-review", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, reason: "No confirmed SabayStore identity match" }); continue; }
    const floor = p.costUsd == null ? null : r2(p.costUsd + 0.01);
    if (floor != null && best.price < floor) {
      rows.push({ status: APPLY ? "closed-cost" : "would-close-cost", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, sabayPrice: best.price, cost: p.costUsd, label: best.label, url: best.url });
      if (APPLY && CLOSE_UNPROFITABLE && p.active) await prisma.product.update({ where: { id: p.id }, data: { active: false } });
      continue;
    }
    if (best.price === p.priceUsd && p.active) { rows.push({ status: "already-priced", productId: p.id, game: p.game.slug, product: p.name, price: best.price, label: best.label, url: best.url }); continue; }
    rows.push({ status: APPLY ? "applied" : "ready", productId: p.id, game: p.game.slug, product: p.name, currentPrice: p.priceUsd, target: best.price, label: best.label, url: best.url });
    if (APPLY) await prisma.product.update({ where: { id: p.id }, data: { priceUsd: best.price, active: true } });
  }
  const output = path.resolve(process.cwd(), "tmp-research", `sabaystore-careful-${APPLY ? "applied" : "dry-run"}.json`);
  await fs.writeFile(output, JSON.stringify({ generatedAt: new Date().toISOString(), apply: APPLY, rows }, null, 2));
  console.log(JSON.stringify({ output, counts: rows.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {} as Record<string, number>) }, null, 2));
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
