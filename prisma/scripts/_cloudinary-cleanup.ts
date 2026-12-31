// List all images in Cloudinary folder 'topupwebsite' — identify which are
// referenced by DB rows (KEEP) vs unreferenced (CANDIDATE for deletion).
// Read-only. --delete would remove candidates.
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

// normalize a URL to a public_id candidate
function extractIds(url: string | null): string[] {
  if (!url) return [];
  const out: string[] = [];
  const m = url.match(/cloudinary\.com\/[^/]+\/image\/upload\/(?:[^/]*\/)?(?:v\d+\/)?(.+?)(\.[a-zA-Z]+)?$/);
  if (m) {
    out.push(m[1]);
    // also without transform segment
    const m2 = url.match(/cloudinary\.com\/[^/]+\/image\/upload\/(?:v\d+\/)?(.+?)(\.[a-zA-Z]+)?$/);
    if (m2) out.push(m2[1]);
  }
  return out;
}

async function main() {
  // 1. all referenced ids from DB
  const referenced = new Set<string>();
  const products = await prisma.product.findMany({ select: { imageUrl: true } });
  const games = await prisma.game.findMany({ select: { imageUrl: true, bannerUrl: true } });
  for (const p of products) for (const id of extractIds(p.imageUrl)) referenced.add(id);
  for (const g of games) { for (const id of extractIds(g.imageUrl)) referenced.add(id); for (const id of extractIds(g.bannerUrl)) referenced.add(id); }
  console.log('referenced public_ids (from DB):', referenced.size);

  // 2. all assets in topupwebsite
  let cursor: string | undefined;
  const all: string[] = [];
  do {
    const res = await cloudinary.api.resources({ type: 'upload', prefix: 'topupwebsite', max_results: 500, next_cursor: cursor });
    for (const r of res.resources) all.push(r.public_id);
    cursor = res.next_cursor;
  } while (cursor);
  console.log('assets in topupwebsite:', all.length);

  const candidates = all.filter(id => !referenced.has(id));
  console.log('unreferenced (deletable):', candidates.length);
  for (const id of candidates.slice(0, 40)) console.log('  CANDIDATE', id);
  if (candidates.length > 40) console.log(`  ... and ${candidates.length - 40} more`);

  if (DELETE && candidates.length) {
    // delete in batches of 100
    for (let i = 0; i < candidates.length; i += 100) {
      const batch = candidates.slice(i, i + 100);
      const res = await cloudinary.api.delete_resources(batch);
      const deleted = Object.entries(res.deleted).filter(([, v]) => v === 'deleted').length;
      console.log(`batch ${i / 100 + 1}: deleted ${deleted}/${batch.length}`);
    }
  }
}
main().finally(() => prisma.$disconnect());
