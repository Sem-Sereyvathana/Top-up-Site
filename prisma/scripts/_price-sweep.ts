// Full price-vs-competitor sweep + value verdict for unmatched products.
// Read-only. For every active supplier product:
//   1. Try Kiraga match (units + currency label, from fresh kiraga-prices-latest.json)
//   2. Else try Sabay match (from fresh sabay-prices-latest.json)
//   3. Else: stack-value verdict (is a <=3-stack of same-lane packages cheaper?)
//      + margin vs cost.
// Exclusions mirror _value-fixpoint.ts (passes/deals/bundles/FR are separate lanes).
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";

const prisma = new PrismaClient();

const SKIP = /pass|deal|membership|lucky|rebate|chest|spin|scratch|bundle|pack|premium\b|welkin|twilight/i;
const FR = /first top.?up|\+\d+/i;
const EXCLUDED_GAMES = /roblox|robux|minecraft|gift.?card|telegram/i;

const LANE_MATCH: Record<string, RegExp[]> = {
  'blood-strike': [/^\d+ ?BC$/i],
  'delta-force': [/^\d+ Delta Coins$/i],
  'free-fire-indonesia': [/^\d+ Diamonds$/i],
  'free-fire-kh': [/^\d+ Diamonds$/i],
  'free-fire-vietnam': [/^\d+ Diamonds$/i],
  'genshin-impact-global': [/^\d+( \+ \d+)? Genesis Crystals$/i],
  'honkai-impact-3rd-kh': [/^\d+ B-Chips$/i, /^\d+ Crystals$/i],
  'honor-of-kings': [/^\d+ Tokens$/i],
  'league-of-legends-kh': [/^\d+ RP$/i],
  'magic-chess-go-go-kh': [/^\d+ Diamonds$/i],
  'mobile-legends-kh': [/^\d+ Diamond$/i],
  'sausage-man': [/^\d+ Candies$/i],
  'stumble-guys': [/^\d+ Gems$/i, /^\d+ Tokens$/i],
  'valorant-indonesia': [/^\d+ VP$/i], 'valorant-kh': [/^\d+ VP$/i],
  'valorant-malaysia': [/^\d+ VP$/i], 'valorant-philippines': [/^\d+ VP$/i],
  'valorant-singapore': [/^\d+ VP$/i], 'valorant-vietnam': [/^\d+ VP$/i],
  'wild-rift-kh': [/^\d+ Wild Cores$/i],
  'zepeto': [/^\d+ ZEMS$/i, /^\d+ Coins$/i],
};

// our slug -> kiraga snapshot key (same mapping as scripts/collect-kiraga-prices.ts PAGES)
const KIRAGA_KEY: Record<string, string> = {
  "mobile-legends-kh": "mobile-legends-kh",
  "mobile-legends-indonesia": "mobile-legends-indonesia",
  "mobile-legends-singapore": "mobile-legends-singapore",
  "mobile-legends-philippines": "mobile-legends-philippines",
  "free-fire-kh": "free-fire-kh",
  "free-fire-indonesia": "free-fire-indonesia",
  "free-fire-vietnam": "free-fire-vietnam",
  "honor-of-kings": "honor-of-kings",
  "valorant-kh": "valorant-kh",
  "zepeto": "zepeto",
  "pubg-mobile-auto": "pubg-mobile-auto",
  "delta-force": "delta-force",
  "blood-strike": "blood-strike",
  "honkai-star-rail-global": "honkai-star-rail-global",
  "genshin-impact-global": "genshin-impact-global",
  "magic-chess-go-go-kh": "magic-chess-go-go-kh",
};

// our slug -> sabay snapshot key (same as _sabay-crawler.ts PAGES)
const SABAY_KEY: Record<string, string> = {
  "growtopia": "growtopia",
  "8-ball-pool": "8-ball-pool",
  "league-of-legends-kh": "league-of-legends-kh",
  "wild-rift-kh": "wild-rift-kh",
  "free-fire-vietnam": "free-fire-vn",
  "honkai-impact-3rd-kh": "honkai-impact-3rd-kh",
  "sausage-man": "sausage-man",
  "stumble-guys": "stumble-guys",
  "magic-chess-go-go-kh": "magic-chess-go-go-kh",
};

function unitsOf(name: string, amount: number, bonus: number): number {
  const m = name.match(/([0-9][0-9,]*)\s*(?:\+\s*([0-9][0-9,]*))?/);
  if (!m) return amount + bonus;
  return Number(m[1].replace(/,/g, "")) + (m[2] ? Number(m[2].replace(/,/g, "")) : 0);
}
function currencyLabel(name: string): string {
  return name.replace(/^[^A-Za-z]*(?:[0-9][0-9,]*)(?:\s*\+\s*[0-9][0-9,]*)?\s*/i, "").trim().toLowerCase();
}
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

type Offer = { label: string; price: number };
function matchOffer(offers: Offer[], units: number, label: string): Offer | null {
  const cands = offers.filter((o) => {
    if (!o || typeof o.label !== "string" || !Number.isFinite(o.price)) return false;
    const oUnits = unitsOf(o.label, 0, 0);
    const oLabel = currencyLabel(o.label);
    return oUnits === units && (oLabel === label || oLabel.includes(label) || label.includes(oLabel));
  });
  if (!cands.length) return null;
  return cands.sort((a, b) => a.price - b.price)[0];
}

async function main() {
  const kiraga = JSON.parse(fs.readFileSync("data/kiraga-prices-latest.json", "utf8"));
  let sabay: any = null;
  try {
    sabay = JSON.parse(fs.readFileSync("data/sabay-prices-latest.json", "utf8"));
    // Sabay records use `name`, normalize to `label` like Kiraga
    for (const k of Object.keys(sabay.games ?? {}))
      sabay.games[k] = sabay.games[k].map((o: any) => ({ label: String(o.name ?? o.label), price: o.price }));
  } catch {}

  const games = await prisma.game.findMany({ where: { active: true }, select: { id: true, slug: true, name: true } });
  const counts: Record<string, number> = {};
  const report: string[] = [];

  for (const g of games) {
    if (EXCLUDED_GAMES.test(g.slug) || EXCLUDED_GAMES.test(g.name)) continue;
    const products = await prisma.product.findMany({
      where: { gameId: g.id, active: true },
      orderBy: { sortOrder: "asc" },
    });
    if (!products.length) continue;

    // cache kiraga/sabay offers for this game once
    const kOffers: Offer[] = KIRAGA_KEY[g.slug] ? (kiraga.games[KIRAGA_KEY[g.slug]] ?? []) : [];
    const sOffers: Offer[] = sabay && SABAY_KEY[g.slug] ? (sabay.games[SABAY_KEY[g.slug]] ?? []) : [];

    // For stack-value: same-lane active products of this game
    const lanes = LANE_MATCH[g.slug] ?? [];
    const laneRows = products.map((p) => {
      let lane: string | null = null;
      for (const rx of lanes) if (rx.test(p.name)) { lane = rx.source; break; }
      return { p, lane, u: unitsOf(p.name, p.amount ?? 0, p.bonus ?? 0) };
    }).filter((x) => x.lane && !SKIP.test(x.p.name) && !FR.test(x.p.name) && (x.p.amount ?? 0) > 0);

    for (const p of products) {
      const u = unitsOf(p.name, p.amount ?? 0, p.bonus ?? 0);
      const label = currencyLabel(p.name);
      let verdict = "";
      let detail = "";

      // 1. Kiraga
      if (kOffers.length && !SKIP.test(p.name) && !FR.test(p.name)) {
        const m = matchOffer(kOffers, u, label);
        if (m) {
          const target = r2(m.price - 0.01);
          if (p.priceUsd <= m.price + 0.005) verdict = "kiraga-cheaper-or-equal";
          else verdict = "kiraga-EXPENSIVE";
          detail = `kira $${m.price.toFixed(2)}${p.priceUsd > m.price + 0.005 ? ` (target $${target.toFixed(2)})` : ""}`;
        }
      }
      // 2. Sabay
      if (!verdict && sOffers.length && !SKIP.test(p.name) && !FR.test(p.name)) {
        const m = matchOffer(sOffers, u, label);
        if (m) {
          if (p.priceUsd <= m.price + 0.005) verdict = "sabay-cheaper-or-equal";
          else verdict = "sabay-EXPENSIVE";
          detail = `sabay $${m.price.toFixed(2)}${p.priceUsd > m.price + 0.005 ? ` (target $${r2(m.price - 0.01).toFixed(2)})` : ""}`;
        }
      }
      // 3. No competitor match -> stack-value verdict
      if (!verdict) {
        const self = laneRows.find((x) => x.p.id === p.id);
        if (!self) { verdict = "no-match"; detail = "no competitor offer and not a lane product"; }
        else {
          const others = laneRows.filter((o) => o.p.id !== p.id && o.lane === self.lane);
          let best: number | null = null; let bestDesc = "";
          for (const o of others) if (o.u >= self.u && o.p.priceUsd < (best ?? Infinity)) { best = o.p.priceUsd; bestDesc = o.p.name; }
          const sorted = others.slice().sort((a, b) => a.p.priceUsd - b.p.priceUsd).slice(0, 8);
          for (let i = 0; i < sorted.length; i++) for (let j = i; j < sorted.length; j++) {
            if (sorted[i].u + sorted[j].u >= self.u) {
              const c = sorted[i].p.priceUsd + sorted[j].p.priceUsd;
              if (c < (best ?? Infinity)) { best = c; bestDesc = `${sorted[i].p.name} + ${sorted[j].p.name}`; }
            }
          }
          for (let i = 0; i < sorted.length; i++) for (let j = i; j < sorted.length; j++) for (let k = j; k < sorted.length; k++) {
            if (sorted[i].u + sorted[j].u + sorted[k].u >= self.u) {
              const c = sorted[i].p.priceUsd + sorted[j].p.priceUsd + sorted[k].p.priceUsd;
              if (c < (best ?? Infinity)) { best = c; bestDesc = `${sorted[i].p.name} + ${sorted[j].p.name} + ${sorted[k].p.name}`; }
            }
          }
          if (best !== null && best < p.priceUsd - 0.005) {
            verdict = "no-match/DOMINATED";
            detail = `stack $${r2(best).toFixed(2)} via ${bestDesc} (cost $${(p.costUsd ?? 0).toFixed(2)})`;
          } else {
            verdict = "no-match/good-value";
            const margin = p.costUsd ? ((p.priceUsd - p.costUsd) / p.priceUsd * 100).toFixed(1) : "?";
            detail = `margin ${margin}%`;
          }
        }
      }

      counts[verdict] = (counts[verdict] ?? 0) + 1;
      const margin = p.costUsd ? ((p.priceUsd - p.costUsd) / p.priceUsd * 100).toFixed(0) : "?";
      report.push(`${g.slug.padEnd(26)} ${p.name.padEnd(44)} ours $${p.priceUsd.toFixed(2).padStart(6)} | ${verdict.padEnd(24)} ${detail} | margin ${margin}%`);
    }
  }

  console.log(JSON.stringify(counts, null, 0));
  console.log("");
  // group report by verdict for readability
  const order = ["kiraga-EXPENSIVE", "sabay-EXPENSIVE", "no-match/DOMINATED", "no-match/good-value", "kiraga-cheaper-or-equal", "sabay-cheaper-or-equal", "no-match"];
  for (const v of order) {
    const list = report.filter((l) => l.includes(`| ${v} `));
    if (!list.length) continue;
    console.log(`── ${v} (${list.length}) ──`);
    for (const l of list) console.log("  " + l);
    console.log("");
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
