import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function curl(url: string): Promise<string> {
  const { stdout } = await run('curl', ['-s', '-A', UA, url], { maxBuffer: 20 * 1024 * 1024 });
  return stdout;
}

async function main() {
  const PAGES: Array<[string, string]> = [
    ['growtopia', 'growtopia'],
    ['8-ball-pool', '8-ball-pool'],
    ['league-of-legends-kh', 'league-of-legends-kh'],
    ['wild-rift-kh', 'wild-rift-kh'],
    ['free-fire-vietnam', 'free-fire-vn'],
    ['sausage-man', 'sausage-man'],
    ['stumble-guys', 'stumble-guys'],
    ['honkai-impact-3rd-kh', 'honkai-impact-3rd-kh'],
    ['eafc-mobile-kh', 'eafc-mobile-kh'],
    ['delta-force', 'delta-force'],
    ['magic-chess-go-go-kh', 'magic-chess-go-go-global'],
    ['mobile-legends-adventure', 'mobile-legends-adventure'],
  ];
  for (const [ours, sabay] of PAGES) {
    try {
      const html = await curl(`https://www.sabaystore.com/games/${sabay}`);
      const recs: Array<[string, number, string]> = [];
      const re = /\\"id\\":\\"sb_[a-z0-9]+\\",\\"name\\":\\"([^"]{1,80})\\",\\"amount\\":(-?\d+),\\"bonus\\":(\d+),\\"priceUsd\\":([0-9.]+),\\"badge\\":(null|\\"[^"]*\\"),\\"imageUrl\\":(null|\\"[^"]*\\"),\\"inStock\\":(\w+)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(html))) recs.push([m[1], Number(m[4]), m[7]]);
      const seen = new Set<string>();
      console.log('== ' + ours + (recs.length ? '' : ' (NO PARSE — ' + html.length + 'b)'));
      for (const [t, p, stock] of recs) {
        if (seen.has(t)) continue;
        seen.add(t);
        console.log('  $' + p.toFixed(2) + (stock === 'false' ? ' [out]' : '') + ' ' + t);
      }
    } catch (e: any) {
      console.log('== ' + ours + ' ERROR: ' + e.message);
    }
    await new Promise(r => setTimeout(r, 2500));
  }
}
main();
