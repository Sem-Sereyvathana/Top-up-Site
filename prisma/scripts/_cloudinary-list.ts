// List ALL images in the Cloudinary 'sharustore' cloud (product image folder).
// Read-only — prints public_id, folder, and which DB rows reference each.
// Deletion happens in a second step after review.
import { v2 as cloudinary } from 'cloudinary';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
for (const line of (require('fs').readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}

async function main() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });

  // gather all resource_ids per folder
  const folders = new Map<string, number>();
  let next_cursor: string | undefined;
  const all: Array<{ public_id: string; folder: string }> = [];
  do {
    const res = await cloudinary.api.resources({
      type: 'upload',
      max_results: 500,
      next_cursor,
      fields: ['public_id'],
    });
    for (const r of res.resources) {
      const folder = r.public_id.split('/').slice(0, -1).join('/') || '(root)';
      folders.set(folder, (folders.get(folder) ?? 0) + 1);
      all.push({ public_id: r.public_id, folder });
    }
    next_cursor = res.next_cursor;
  } while (next_cursor);

  console.log('=== folders ===');
  for (const [f, n] of [...folders.entries()].sort()) console.log(`  ${f.padEnd(30)} ${n} images`);
  console.log('total:', all.length);

  // which are referenced by DB?
  const products = await prisma.product.findMany({ select: { name: true, imageUrl: true } });
  const games = await prisma.game.findMany({ select: { name: true, imageUrl: true, bannerUrl: true } });
  const refs = new Map<string, string[]>();
  const addRef = (url: string | null, who: string) => {
    if (!url) return;
    const m = url.match(/cloudinary\.com\/[^/]+\/image\/upload\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z]+)?$/);
    if (m) {
      const key = m[1].replace(/^topupwebsite\//, '').replace(/^sharustore\//, '');
      if (!refs.has(key)) refs.set(key, []);
      refs.get(key)!.push(who);
    }
  };
  products.forEach(p => addRef(p.imageUrl, `product: ${p.name}`));
  games.forEach(g => { addRef(g.imageUrl, `game: ${g.name}`); addRef(g.bannerUrl, `game banner: ${g.name}`); });

  console.log('\n=== referenced assets (by public_id tail) ===');
  for (const [k, who] of refs) console.log(`  ${k.padEnd(50)} <- ${who.slice(0, 2).join(', ')}${who.length > 2 ? ` +${who.length - 2} more` : ''}`);
}
main().finally(() => prisma.$disconnect());
