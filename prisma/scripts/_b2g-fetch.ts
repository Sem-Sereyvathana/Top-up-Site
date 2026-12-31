// Fetch live B2G costs via curl (works around tsx env loading) and save to JSON.
// Read-only against the supplier API.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
const run = promisify(execFile);

const GAMES = ["mlbb", "mlbb_ph", "mlbb_sgmy", "freefire_kh", "freefire_sgmy", "freefire_sg", "valorant_kh", "hok"];

// allow extra game codes via CLI: npx tsx _b2g-fetch.ts mlbb_id
const extra = process.argv.slice(2);

async function main() {
  const env = fs.readFileSync(".env", "utf8");
  const m = env.match(/BAY2GAME_API_KEY=(\S+)/);
  if (!m) { console.error("no key in .env"); process.exit(1); }
  const key = m[1];
  const out: Record<string, Array<{ code: string; name: string; price: number }>> = {};
  for (const gc of [...new Set([...GAMES, ...extra])]) {
    const { stdout } = await run("curl", ["-s", "--max-time", "25", `https://api.bay2game.com/api/products?api_key=${key}&game_code=${gc}`], { maxBuffer: 20 * 1024 * 1024 });
    let j: any;
    try { j = JSON.parse(stdout); } catch { console.log(`${gc}: BAD JSON`); continue; }
    const ps = j.products || [];
    out[gc] = ps.map((p: any) => ({ code: p.product_code, name: p.name, price: p.sell_price }));
    console.log(`${gc}: ${ps.length} products`);
    await new Promise(r => setTimeout(r, 400));
  }
  fs.writeFileSync("data/b2g-costs-latest.json", JSON.stringify({ generatedAt: new Date().toISOString(), games: out }, null, 2));
  console.log("wrote data/b2g-costs-latest.json");
}
main();
