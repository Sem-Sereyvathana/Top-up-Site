// Classify the remaining 37 Cloudinary images by their DB references:
//   KEEP = referenced by a game row (logo) OR a pass/membership/VIP product
//   DELETE = referenced only by currency packages (diamonds/coins/chests)
// Dry run by default; --delete removes the DELETE class.
import { v2 as cloudinary } from 'cloudinary';
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';

const prisma = new PrismaClient();
for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const DELETE = process.argv.includes('--delete');

const KEEP_NAME = /pass|membership|vip|elite pack|welkin|blessing|twilight/i;

function extractIds(url: string | null): string[] {
  if (!url) return [];
  const out: string[] = [];
  const m = url.match(/cloudinary\.com\/[^/]+\/image\/upload\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z]+)?$/);
  if (m) {
    out.push(m[1]);
    const m2 = url.match(/cloudinary\.com\/[^/]+\/image\/upload\/v\d+\/(.+?)(?:\.[a-zA-Z]+)?$/);
    if (m2) out.push(m2[1]);
  }
  return out;
}

async function main() {
  const refs = new Map<string, { games: string[]; products: string[] }>();
  const add = (url: string | null, who: string, isGame: boolean) => {
    for (const id of extractIds(url)) {
      if (!refs.has(id)) refs.set(id, { games: [], products: [] });
      const r = refs.get(id)!;
      (isGame ? r.games : r.products).push(who);
    }
  };
  for (const g of await prisma.game.findMany({ select: { name: true, imageUrl: true, bannerUrl: true } })) {
    add(g.imageUrl, g.name, true); add(g.bannerUrl, g.name + ' banner', true);
  }
  for (const p of await prisma.product.findMany({ select: { name: true, imageUrl: true } })) add(p.imageUrl, p.name, false);

  let cursor: string | undefined;
  const all: string[] = [];
  do {
    const res = await cloudinary.api.resources({ type: 'upload', prefix: 'topupwebsite', max_results: 500, next_cursor: cursor });
    for (const r of res.resources) all.push(r.public_id);
    cursor = res.next_cursor;
  } while (cursor);

  const keep: string[] = [], del: string[] = [], unknown: string[] = [];
  for (const id of all) {
    const r = refs.get(id);
    if (!r || (!r.games.length && !r.products.length)) { unknown.push(id); continue; }
    if (r.games.length) { keep.push(id); continue; }               // game logo/banner
    if (r.products.some(n => KEEP_NAME.test(n))) { keep.push(id); continue; } // pass product
    del.push(id);                                                   // pure currency package
  }

  console.log('KEEP (game logos + passes):');
  for (const id of keep) console.log(`  ${id.split('/').pop()}  <- ${[...refs.get(id)!.games, ...refs.get(id)!.products].slice(0, 2).join(', ')}`);
  console.log(`\nDELETE (currency chests) — ${del.length}:`);
  for (const id of del) console.log(`  ${id.split('/').pop()}  <- ${refs.get(id)!.products.slice(0, 2).join(', ')}`);
  if (unknown.length) console.log(`\nUNKNOWN (no DB ref) — ${unknown.length}: ${unknown.map(i => i.split('/').pop()).join(', ')}`);

  if (DELETE && del.length) {
    for (let i = 0; i < del.length; i += 100) {
      const batch = del.slice(i, i + 100);
      const res = await cloudinary.api.delete_resources(batch);
      const n = Object.values(res.deleted).filter(v => v === 'deleted').length;
      console.log(`deleted batch ${i / 100 + 1}: ${n}/${batch.length}`);
    }
  }
}
main().finally(() => prisma.$disconnect());
