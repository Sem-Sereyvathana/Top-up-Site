import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Kiraga price crawler — fetches every game page Kiraga sells that overlaps
// our catalog, extracts offer title+price from the embedded Next.js payload,
// and writes data/kiraga-prices-latest.json for lib/kiragaWatch.ts.
//
// Dry list of pages it reads (public store pages, one request each, 4s pause
// between requests to stay polite):
//   mlbb-kh, mlbb_id, mlbb-mysg, mlbb-php, freefire-kh, freefire_id,
//   freefire-vn, hok, valorant_kh, zepeto, pubgm, deltaforce, blood-strike,
//   honkai_star_rail, genshin, magicchessgogo

const BASE_URL = (process.env.KIRAGA_BASE_URL || "https://kiragamestore.com").replace(/\/+$/, "");
const PAGES = [
  ["mobile-legends-kh", "mlbb-kh"],
  ["mobile-legends-indonesia", "mlbb_id"],
  ["mobile-legends-singapore", "mlbb-mysg"],
  ["mobile-legends-philippines", "mlbb-php"],
  ["free-fire-kh", "freefire-kh"],
  ["free-fire-indonesia", "freefire_id"],
  ["free-fire-vietnam", "freefire-vn"],
  ["honor-of-kings", "hok"],
  ["valorant-kh", "valorant_kh"],
  ["zepeto", "zepeto"],
  ["pubg-mobile-auto", "pubgm"],
  ["delta-force", "deltaforce"],
  ["blood-strike", "blood-strike"],
  ["honkai-star-rail-global", "honkai_star_rail"],
  ["genshin-impact-global", "genshin"],
  ["magic-chess-go-go-kh", "magicchessgogo"],
] as const;

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
// Kiraga rate-limits bursts: after ~4 rapid requests pages come back as
// stripped "not-found" shells for ~30s. Space requests well apart and retry
// once after a cooldown when a page comes back empty.
const PAUSE_MS = 8000;
const COOLDOWN_MS = 35000;

// Parent offer cards only: they carry "walletQuote"; the nested stock records
// inside "products":[...] do NOT render on the page and carry lower internal
// prices. Matching title+walletQuote-position keeps only the sell price.
const RE = /"title\\":\\"([^"]{1,70})\\",\\"icon\\":\\"[^"]*\\",\\"status\\":\\"public\\",\\"priority\\":\d+,\\"price\\":([0-9.]+),\\"regularPrice\\":[0-9.]+,\\"salePrice\\":[0-9.]+,\\"walletQuote\\"/g;

async function fetchOffers(slug: string): Promise<Array<{ label: string; price: number }>> {
  const attempt = async () => {
    // Node's fetch (undici) is Cloudflare-challenged by TLS fingerprint;
    // curl passes. Shell out to curl with a browser UA.
    const res = await fetchViaCurl(`${BASE_URL}/games/${slug}`);
    if (res.includes("Just a moment")) throw new Error("Cloudflare challenge");
    const seen = new Set<string>();
    const items: Array<{ label: string; price: number }> = [];
    let m: RegExpExecArray | null;
    RE.lastIndex = 0;
    while ((m = RE.exec(res))) {
      const label = m[1].replace(/u0026amp;/g, "&").replace(/\s+/g, " ").trim();
      const price = Number(m[2]);
      const key = `${label}|${price}`;
      if (!label || !Number.isFinite(price) || price <= 0 || seen.has(key)) continue;
      seen.add(key);
      items.push({ label, price: Math.round(price * 100) / 100 });
    }
    return items;
  };
  let items = await attempt();
  if (!items.length) {
    // Stripped / rate-limited page: wait out the cooldown and try once more.
    await new Promise((r) => setTimeout(r, COOLDOWN_MS));
    items = await attempt();
  }
  if (!items.length) throw new Error("no offers extracted after retry");
  return items;
}

const CURL_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
async function fetchViaCurl(url: string): Promise<string> {
  const { execFile } = await import("node:child_process");
  return new Promise((resolve, reject) => {
    execFile(
      "curl",
      ["-s", "--max-time", "25", "-A", CURL_UA, "-H", `Referer: ${BASE_URL}/`, url],
      { encoding: "utf8", maxBuffer: 20 * 1024 * 1024, windowsHide: true },
      (err, stdout) => (err ? reject(err) : resolve(stdout))
    );
  });
}

async function main() {
  const out: { generatedAt: string; games: Record<string, Array<{ label: string; price: number }>> } = {
    generatedAt: new Date().toISOString(),
    games: {},
  };
  let failed = 0;
  for (const [game, slug] of PAGES) {
    try {
      const items = await fetchOffers(slug);
      out.games[game] = items;
      console.log(`${game}: ${items.length} offers`);
    } catch (e: any) {
      failed++;
      console.warn(`${game}: FAILED — ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, PAUSE_MS));
  }
  if (failed === PAGES.length) {
    console.error("every page failed; keeping previous snapshot");
    process.exit(1);
  }
  const dir = path.resolve(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "kiraga-prices-latest.json"), JSON.stringify(out, null, 2));
  console.log(`wrote data/kiraga-prices-latest.json (${failed} failed)`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
