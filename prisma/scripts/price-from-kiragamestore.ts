import { PrismaClient } from "@prisma/client";
import { partsFor, readOffers } from "../../lib/fazercards";
import ladders from "./kiragama-ladders.json";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const EXCLUDED_GAMES = /roblox|robux|minecraft/i;
const SPECIAL = /pass|membership|bundle|pack|subscription|monthly|weekly|premium|elite|prime|season|battle|lucky|special|gift|first|level|card|chest|ticket|material|cash|scratch|coda|operations|warfare/i;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const minPrice = (cost: number) => r2(cost + 0.01);

type Ladder = { units: number; label: string; price: number }[];
const ladderMap = ladders as Record<string, Ladder>;

function packageUnits(name: string, amount: number, bonus: number) {
  const match = name.match(/([0-9][0-9,]*)\s*(?:\+\s*([0-9][0-9,]*))?/);
  if (!match) return amount + bonus;
  return Number(match[1].replace(/,/g, "")) + (match[2] ? Number(match[2].replace(/,/g, "")) : 0);
}
function currencyLabel(name: string) {
  return name.replace(/^[^A-Za-z]*(?:[0-9][0-9,]*)(?:\s*\+\s*[0-9][0-9,]*)?\s*/i, "").trim().toLowerCase();
}
function kiraPrice(gameSlug: string, name: string, amount: number, bonus: number) {
  const ladder = ladderMap[gameSlug];
  if (!ladder) return null;
  const units = packageUnits(name, amount, bonus);
  const label = currencyLabel(name);
  const candidates = ladder.filter((x) => x.label === label || x.label.includes(label) || label.includes(x.label));
  if (!candidates.length) return null;
  const exact = candidates.find((x) => x.units === units);
  if (exact) return exact.price;
  const lower = candidates.filter((x) => x.units < units).at(-1);
  const upper = candidates.find((x) => x.units > units);
  if (lower && upper) {
    const t = (units - lower.units) / (upper.units - lower.units);
    return lower.price + t * (upper.price - lower.price);
  }
  const nearest = candidates.reduce((a, b) => Math.abs(a.units - units) < Math.abs(b.units - units) ? a : b);
  return nearest.price * units / nearest.units;
}
async function costFor(category: string, offerId: string, offers: Map<string, { cost: number }>) {
  let total = 0;
  for (const part of partsFor(category, offerId)) {
    if (part.kind !== "topup") continue;
    const offer = offers.get(part.offerId);
    if (!offer) return null;
    total += offer.cost;
  }
  return total;
}
async function main() {
  const games = await prisma.game.findMany({ where: { active: true, supplierSlug: { not: null } }, select: { id: true, slug: true, name: true, supplierSlug: true, currencyName: true } });
  const products = await prisma.product.findMany({ where: { supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } }, select: { id: true, gameId: true, name: true, amount: true, bonus: true, priceUsd: true, stock: true, supplierOfferId: true } });
  const gamesById = new Map(games.map((g) => [g.id, g]));
  const cache = new Map<string, Map<string, { cost: number }>>();
  let repriced = 0, closed = 0, reopened = 0, skipped = 0;
  for (const p of products) {
    const game = gamesById.get(p.gameId);
    if (!game || EXCLUDED_GAMES.test(`${game.slug} ${game.name} ${game.currencyName} ${p.name}`) || p.amount <= 0 || SPECIAL.test(`${p.name} ${p.supplierOfferId}`)) { skipped++; continue; }
    const kira = kiraPrice(game.slug, p.name, p.amount, p.bonus);
    if (kira === null) { skipped++; continue; }
    const category = game.supplierSlug!;
    if (!cache.has(category)) cache.set(category, await readOffers(category, "topup"));
    const cost = await costFor(category, p.supplierOfferId!, cache.get(category)!);
    if (cost === null) { skipped++; continue; }
    const target = r2(kira - 0.01);
    if (target < minPrice(cost)) {
      console.log(`${APPLY ? "CLOSE" : "would close"} ${game.slug} / ${p.name}: Kira-equivalent $${kira.toFixed(2)}, target $${target.toFixed(2)}, cost $${cost.toFixed(2)}`);
      if (APPLY && p.stock !== 0) await prisma.product.update({ where: { id: p.id }, data: { stock: 0 } });
      closed++; continue;
    }
    console.log(`${APPLY ? "SET" : "would set"} ${game.slug} / ${p.name}: $${p.priceUsd.toFixed(2)} -> $${target.toFixed(2)} (Kira $${kira.toFixed(2)}, cost $${cost.toFixed(2)})`);
    if (APPLY) { await prisma.product.update({ where: { id: p.id }, data: { priceUsd: target, ...(p.stock === 0 ? { stock: null } : {}) } }); if (p.stock === 0) reopened++; }
    repriced++;
  }
  console.log(`\n${APPLY ? "APPLIED" : "DRY RUN"}: ${repriced} repriced, ${closed} would close, ${reopened} reopened, ${skipped} skipped.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
