// Batch-generates chest package logos from the user's sample, uploads to Cloudinary,
// and wires product imageUrl.
//
// Pipeline per unique amount:
//   1. load sample (135x181, fake checkerboard bg) -> chroma-key + erase old number
//      + halo cleanup + largest-component -> keyed chest RGBA (done ONCE)
//   2. render amount text via resvg (white fill, dark outline)
//   3. compose 512x512: chest top, number centered below
//   4. upload to Cloudinary topupwebsite/packages/<slug> and update DB
//
// Usage:
//   npx tsx prisma/scripts/_chest-batch.ts --list          # dry-run: show plan
//   npx tsx prisma/scripts/_chest-batch.ts --render-only   # generate PNGs locally, no upload/DB
//   npx tsx prisma/scripts/_chest-batch.ts --apply         # generate + upload + wire DB
import { Resvg } from '@resvg/resvg-js';
import { PNG } from 'pngjs';
import { v2 as cloudinary } from 'cloudinary';
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const APPLY = process.argv.includes('--apply');
const RENDER_ONLY = process.argv.includes('--render-only');
const OUT_DIR = 'data/chest-logos';
const SAMPLE = 'image for claude diagnose/image copy 40.png';

const prisma = new PrismaClient();
for (const line of (fs.readFileSync('.env', 'utf8') as string).split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}

// ---------- passes/memberships/roblox exclusions ----------
const EXCLUDE = /pass|membership|vip|welkin|blessing|twilight|weekly|monthly|subscription|roblox|robux|prime\s?\d|deal|account|gift\s?card|stars?\b|golden|scratcher|wow\s?coins?/i;

// ---------- step 1: keyed chest (once) ----------
function keyedChest(): { rgba: Buffer; w: number; h: number } {
  const src = PNG.sync.read(fs.readFileSync(SAMPLE));
  const { width: W, height: H, data } = src;

  const isBg = (r: number, g: number, b: number) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return mx < 135 && mx - mn < 28 && b - r > -30 && b - r < 65;
  };
  const out = Buffer.from(data);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    if (isBg(data[o], data[o + 1], data[o + 2])) out[o + 3] = 0;
  }

  // chest bottom: last row with enough warm saturated pixels
  let chestBottom = 0;
  for (let y = 0; y < H; y++) {
    let brown = 0;
    for (let x = 20; x < W; x++) {
      const o = (y * W + x) * 4;
      if (data[o] > 120 && data[o] > data[o + 1] + 25 && data[o + 1] > data[o + 2]) brown++;
    }
    if (brown >= 3) chestBottom = y;
  }

  // halo erase rows chestBottom-4..+6: light desaturated pixels
  for (let y = Math.max(0, chestBottom - 4); y <= chestBottom + 6 && y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      if (out[o + 3] === 0) continue;
      const r = out[o], g = out[o + 1], b = out[o + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx > 95 && mx - mn < 30) out[o + 3] = 0;
    }
  }

  // largest connected component
  const labels = new Int32Array(W * H);
  const sizes: number[] = [0];
  const queue: number[] = [];
  for (let y0 = 0; y0 < H; y0++) {
    for (let x0 = 0; x0 < W; x0++) {
      const idx = y0 * W + x0;
      if (labels[idx] !== 0 || out[idx * 4 + 3] <= 10) continue;
      const id = sizes.length;
      sizes.push(0);
      queue.push(x0, y0);
      labels[idx] = id;
      while (queue.length) {
        const qx = queue.shift()!, qy = queue.shift()!;
        sizes[id]++;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const nx = qx + dx, ny = qy + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H) {
            const n = ny * W + nx;
            if (labels[n] === 0 && out[n * 4 + 3] > 10) {
              labels[n] = id;
              queue.push(nx, ny);
            }
          }
        }
      }
    }
  }
  let bestId = 1, bestSz = 0;
  for (let i = 1; i < sizes.length; i++) if (sizes[i] > bestSz) { bestSz = sizes[i]; bestId = i; }
  for (let i = 0; i < W * H; i++) {
    if (labels[i] !== 0 && labels[i] !== bestId) out[i * 4 + 3] = 0;
  }

  // bounding box
  let minX = W, minY = H, maxX = 0, maxY = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (out[(y * W + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const cw = maxX - minX + 1, ch = maxY - minY + 1;
  const cropped = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const so = ((y + minY) * W + (x + minX)) * 4;
      const do_ = (y * cw + x) * 4;
      cropped[do_] = out[so]; cropped[do_ + 1] = out[so + 1];
      cropped[do_ + 2] = out[so + 2]; cropped[do_ + 3] = out[so + 3];
    }
  }
  console.log(`chest keyed: box ${cw}x${ch} (cut at row ${chestBottom})`);
  return { rgba: cropped, w: cw, h: ch };
}

// ---------- step 2: number layer ----------
function numberLayer(amount: string): { rgba: Buffer; w: number; h: number } {
  // render text at high res, trim transparent margins
  const W = 1600, H = 500;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <text x="${W / 2}" y="${H * 0.74}" font-family="'Arial Black','Segoe UI',sans-serif" font-weight="900" font-size="340"
    fill="#ffffff" stroke="#1b2a4a" stroke-width="46" stroke-linejoin="round" paint-order="stroke" text-anchor="middle">${amount}</text>
  <text x="${W / 2}" y="${H * 0.74}" font-family="'Arial Black','Segoe UI',sans-serif" font-weight="900" font-size="340"
    fill="#ffffff" text-anchor="middle">${amount}</text>
</svg>`;
  const pngBuf = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
  const p = PNG.sync.read(pngBuf);
  // trim
  let minX = p.width, minY = p.height, maxX = 0, maxY = 0;
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      if (p.data[(y * p.width + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const w = maxX - minX + 1, h = maxY - minY + 1;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const so = ((y + minY) * p.width + (x + minX)) * 4;
      const do_ = (y * w + x) * 4;
      out[do_] = p.data[so]; out[do_ + 1] = p.data[so + 1];
      out[do_ + 2] = p.data[so + 2]; out[do_ + 3] = p.data[so + 3];
    }
  }
  return { rgba: out, w, h };
}

// ---------- step 3: compose 512x512 ----------
function compose(chest: { rgba: Buffer; w: number; h: number }, num: { rgba: Buffer; w: number; h: number }): Buffer {
  const S = 512;
  const out = Buffer.alloc(S * S * 4);

  // bilinear-scale helper
  function scale(src: { rgba: Buffer; w: number; h: number }, dw: number, dh: number): { rgba: Buffer; w: number; h: number } {
    const dst = Buffer.alloc(dw * dh * 4);
    for (let y = 0; y < dh; y++) {
      const fy = (y + 0.5) * src.h / dh - 0.5;
      const y0 = Math.max(0, Math.floor(fy));
      const y1 = Math.min(src.h - 1, y0 + 1);
      const wy = fy - y0;
      for (let x = 0; x < dw; x++) {
        const fx = (x + 0.5) * src.w / dw - 0.5;
        const x0 = Math.max(0, Math.floor(fx));
        const x1 = Math.min(src.w - 1, x0 + 1);
        const wx = fx - x0;
        const do_ = (y * dw + x) * 4;
        for (const [sx, sy, wt] of [[x0, y0, (1 - wx) * (1 - wy)], [x1, y0, wx * (1 - wy)], [x0, y1, (1 - wx) * wy], [x1, y1, wx * wy]] as const) {
          const so = (sy * src.w + sx) * 4;
          const a = (src.rgba[so + 3] / 255) * wt;
          dst[do_] += src.rgba[so] * a;
          dst[do_ + 1] += src.rgba[so + 1] * a;
          dst[do_ + 2] += src.rgba[so + 2] * a;
          dst[do_ + 3] += src.rgba[so + 3] * wt;
        }
      }
    }
    return { rgba: dst, w: dw, h: dh };
  }

  // chest: scale to 330 wide keeping aspect, near top
  const chestW = 330;
  const chestH = Math.round(chest.h * chestW / chest.w);
  const chestS = scale(chest, chestW, chestH);
  const chestX = Math.round((S - chestW) / 2);
  const chestY = 20;
  for (let y = 0; y < chestH; y++) {
    for (let x = 0; x < chestW; x++) {
      const so = (y * chestW + x) * 4;
      const a = chestS.rgba[so + 3];
      if (a > 0) {
        const do_ = ((y + chestY) * S + (x + chestX)) * 4;
        out[do_] = chestS.rgba[do_ === so ? so : so]; // placeholder, fixed below
      }
    }
  }
  // proper alpha-over composite for chest
  out.fill(0);
  for (let y = 0; y < chestH; y++) {
    for (let x = 0; x < chestW; x++) {
      const so = (y * chestW + x) * 4;
      const da = chestS.rgba[so + 3] / 255;
      const do_ = ((y + chestY) * S + (x + chestX)) * 4;
      out[do_] = chestS.rgba[so];
      out[do_ + 1] = chestS.rgba[so + 1];
      out[do_ + 2] = chestS.rgba[so + 2];
      out[do_ + 3] = chestS.rgba[so + 3];
    }
  }

  // number: scale to fit 300 wide max, centered, inside canvas with bottom margin
  const numW = Math.min(300, Math.round(S * 0.62));
  const numH = Math.round(num.h * numW / num.w);
  const numS = scale(num, numW, numH);
  const numX = Math.round((S - numW) / 2);
  const numY = Math.min(chestY + chestH - 10, S - numH - 36);
  for (let y = 0; y < numH; y++) {
    for (let x = 0; x < numW; x++) {
      const so = (y * numW + x) * 4;
      const sa = numS.rgba[so + 3];
      if (sa === 0) continue;
      const dx = x + numX, dy = y + numY;
      if (dx < 0 || dx >= S || dy < 0 || dy >= S) continue;
      const do_ = (dy * S + dx) * 4;
      const da = out[do_ + 3] / 255;
      const saN = sa / 255;
      const oa = saN + da * (1 - saN);
      if (oa === 0) continue;
      out[do_] = (numS.rgba[so] * saN + out[do_] * da * (1 - saN)) / oa;
      out[do_ + 1] = (numS.rgba[so + 1] * saN + out[do_ + 1] * da * (1 - saN)) / oa;
      out[do_ + 2] = (numS.rgba[so + 2] * saN + out[do_ + 2] * da * (1 - saN)) / oa;
      out[do_ + 3] = oa * 255;
    }
  }

  const png = new PNG({ width: S, height: S });
  out.copy(png.data);
  return PNG.sync.write(png);
}

// ---------- main ----------
async function main() {
  const products = await prisma.product.findMany({
    where: { active: true },
    select: { id: true, name: true, imageUrl: true, game: { select: { name: true, slug: true } } },
    orderBy: [{ game: { name: 'asc' } }, { name: 'asc' }],
  });

  // group products by amount label (the number(s) we'll draw)
  const byAmount = new Map<string, Array<{ id: number; name: string; game: string; current: string | null }>>();
  for (const p of products) {
    if (EXCLUDE.test(p.name)) continue;
    // strip currency words, keep leading amount (with optional +bonus)
    const m = p.name.match(/^([\d,.]+(?:\s*\+\s*[\d,.]+)?)/);
    if (!m) continue;
    const amount = m[1].replace(/,/g, '').replace(/\s+/g, ' ').trim();
    if (!byAmount.has(amount)) byAmount.set(amount, []);
    byAmount.get(amount)!.push({ id: p.id, name: p.name, game: p.game?.name ?? '?', current: p.imageUrl });
  }

  console.log(`unique amounts: ${byAmount.size}`);
  if (process.argv.includes('--list')) {
    for (const [amt, ps] of [...byAmount.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))) {
      console.log(`  ${amt.padEnd(14)} ${ps.length} products  e.g. [${ps[0].game}] ${ps[0].name}`);
    }
    return;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const chest = keyedChest();

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });

  const slugOf = (a: string) => 'amt-' + a.replace(/\+/g, '-plus-').replace(/\s+/g, '');
  let uploaded = 0, wired = 0;

  for (const [amount, ps] of [...byAmount.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))) {
    const slug = slugOf(amount);
    const file = path.join(OUT_DIR, `${slug}.png`);
    const num = numberLayer(amount);
    const png = compose(chest, num);
    fs.writeFileSync(file, png);
    console.log(`rendered ${slug}.png (${png.length} bytes) <- ${ps.length} products`);

    if (!APPLY) continue;

    // upload
    const res = await cloudinary.uploader.upload(file, {
      public_id: `topupwebsite/packages/${slug}`,
      overwrite: true,
      resource_type: 'image',
    });
    uploaded++;
    // wire all products sharing this amount
    const url = res.secure_url;
    for (const p of ps) {
      await prisma.product.update({ where: { id: p.id }, data: { imageUrl: url } });
      wired++;
    }
    console.log(`  uploaded -> ${url} (${ps.length} products wired)`);
  }

  console.log(`\ndone: ${byAmount.size} images, ${uploaded} uploaded, ${wired} products wired`);
}
main().finally(() => prisma.$disconnect());
