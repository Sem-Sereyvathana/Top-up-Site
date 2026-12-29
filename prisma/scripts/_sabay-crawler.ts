import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
const run = promisify(execFile);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function curl(url: string): Promise<string> {
  const { stdout } = await run('curl', ['-s', '-A', UA, url], { maxBuffer: 20 * 1024 * 1024 });
  return stdout;
}

// SabayStore crawler — writes data/sabay-prices-latest.json.
// Games embed products in the page payload (sb_ records); others (client-rendered)
// come from /api/products?gameSlug=<slug>.
const PAGES: Array<[string, string]> = [
  ['growtopia', 'growtopia'],
  ['8-ball-pool', '8-ball-pool'],
  ['league-of-legends-kh', 'league-of-legends-kh'],
  ['wild-rift-kh', 'wild-rift-kh'],
  ['free-fire-vietnam', 'free-fire-vn'],
  ['honkai-impact-3rd-kh', 'honkai-impact-3rd-kh'],
  ['eafc-mobile-kh', 'eafc-mobile-kh'],
  ['sausage-man', 'sausage-man'],
  ['stumble-guys', 'stumble-guys'],
  ['mobile-legends-adventure', 'mobile-legends-adventure'],
  ['magic-chess-go-go-kh', 'magic-chess-go-go-global'],
];

async function main() {
  const games: Record<string, Array<{ name: string; price: number; inStock: boolean }>> = {};
  for (const [ours, sabay] of PAGES) {
    try {
      let recs: Array<{ name: string; price: number; inStock: boolean }> = [];
      const html = await curl(`https://www.sabaystore.com/games/${sabay}`);
      const re = /\\"id\\":\\"sb_[a-z0-9]+\\",\\"name\\":\\"([^"]{1,80})\\",\\"amount\\":(-?\d+),\\"bonus\\":(\d+),\\"priceUsd\\":([0-9.]+),\\"badge\\":(null|\\"[^"]*\\"),\\"imageUrl\\":(null|\\"[^"]*\\"),\\"inStock\\":(\w+)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(html))) {
        recs.push({ name: m[1], price: Number(m[4]), inStock: m[7] === 'true' });
      }
      if (!recs.length) {
        const json = await curl(`https://www.sabaystore.com/api/products?gameSlug=${sabay}`);
        const d = JSON.parse(json);
        const list = Array.isArray(d) ? d : d.products ?? [];
        for (const p of list) {
          if (p?.name && typeof p.priceUsd === 'number') {
            recs.push({ name: String(p.name), price: p.priceUsd, inStock: p.inStock !== false });
          }
        }
      }
      if (!recs.length) console.log(`SKIP ${ours}: no products`);
      else { games[ours] = recs; console.log(`OK ${ours}: ${recs.length} products`); }
    } catch (e: any) {
      console.log(`FAIL ${ours}: ${e.message}`);
    }
    await new Promise(r => setTimeout(r, 2500));
  }
  fs.writeFileSync('data/sabay-prices-latest.json', JSON.stringify({ generatedAt: new Date().toISOString(), games }, null, 2));
  console.log('wrote data/sabay-prices-latest.json');
}
main();
