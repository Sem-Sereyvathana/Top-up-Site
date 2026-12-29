import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function curl(url: string): Promise<string> {
  const { stdout } = await run('curl', ['-s', '-A', UA, url], { maxBuffer: 20 * 1024 * 1024 });
  return stdout;
}

// SabayStore payload: product cards appear as escaped-JSON with title/status/price
// pattern like the Kiraga one. Try the same extraction first.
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
  ];
  for (const [ours, sabay] of PAGES) {
    try {
      const html = await curl(`https://www.sabaystore.com/games/${sabay}`);
      const recs: Array<[string, number]> = [];
      // pattern A: escaped payload with status+price
      let re = /\\"title\\":\\"([^"]{1,70})\\",\\"icon\\":\\"[^"]*\\",\\"status\\":\\"public\\",\\"priority\\":\d+,\\"price\\":([0-9.]+)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(html))) recs.push([m[1].replace(/u0026amp;/g, '&').trim(), Number(m[2])]);
      if (!recs.length) {
        // pattern B: unescaped
        re = /"title":"([^"]{1,70})","icon":"[^"]*","status":"public","priority":\d+,"price":([0-9.]+)/g;
        while ((m = re.exec(html))) recs.push([m[1].trim(), Number(m[2])]);
      }
      if (!recs.length) {
        console.log('== ' + ours + ' (NO PARSE — ' + html.length + ' bytes)');
      } else {
        console.log('== ' + ours);
        for (const [t, p] of recs) console.log('  ' + t + ' | $' + p.toFixed(2));
      }
    } catch (e: any) {
      console.log('== ' + ours + ' ERROR: ' + e.message);
    }
    await new Promise(r => setTimeout(r, 2500));
  }
}
main();
