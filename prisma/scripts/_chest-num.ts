// Renders the amount text layer for _chest-compose.ps1 (white fill, dark outline).
// Usage: npx tsx prisma/scripts/_chest-num.ts "500" data/_num.png
import { Resvg } from '@resvg/resvg-js';
import * as fs from 'fs';

const amount = process.argv[2] ?? '500';
const out = process.argv[3] ?? 'data/_num.png';

// 3x scale layer: 1215x480 == 405x160 at 3x of the 3x big canvas (i.e. rendered crisp)
const W = 1215, H = 480;
const fs_ = 330;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <text x="${W / 2}" y="${H * 0.74}" font-family="'Arial Black','Segoe UI',sans-serif" font-weight="900" font-size="${fs_}"
    fill="#ffffff" stroke="#1b2a4a" stroke-width="48" stroke-linejoin="round" paint-order="stroke" text-anchor="middle">${amount}</text>
  <text x="${W / 2}" y="${H * 0.74}" font-family="'Arial Black','Segoe UI',sans-serif" font-weight="900" font-size="${fs_}"
    fill="#ffffff" text-anchor="middle">${amount}</text>
</svg>`;

const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: W } });
fs.writeFileSync(out, resvg.render().asPng());
console.log('wrote', out);
