// Builds package logos from the user's sample image (image copy 40.png):
// erases the "39" text and the 3 loose diamonds at bottom-left by making those
// pixels transparent, then draws the new amount centered at the bottom.
// The number does NOT overlap the chest (chest bottom ~y=104, number top ~y=105+),
// so a clean region erase works — no inpainting needed.
//
// Usage: npx tsx prisma/scripts/_chest-from-sample.ts "500" [outPath]
import { Resvg } from '@resvg/resvg-js';
import * as fs from 'fs';

const amount = process.argv[2] ?? '500';
const out = process.argv[3] ?? `data/chest-test-500.png`;
const SAMPLE = 'image for claude diagnose/image copy 40.png';

// Sample is 135x181. Number "39" + loose diamonds occupy roughly y>=104.
// We keep everything above y=103 intact, clear below, then composite a new
// number layer rendered from SVG at 3x scale (405x543) and downsample for AA.
const KEEP_ABOVE = 103; // rows 0..102 kept as-is

function numberSvg(amount: string): string {
  // canvas 405x160 at 3x -> drawn at bottom of 405x543 canvas
  return `<svg xmlns="http://www.w3.org/2000/svg" width="405" height="160" viewBox="0 0 405 160">
  <text x="202" y="118" font-family="'Arial Black','Segoe UI',sans-serif" font-weight="900" font-size="110"
    fill="#ffffff" stroke="#1b2a4a" stroke-width="16" stroke-linejoin="round" paint-order="stroke" text-anchor="middle">${amount}</text>
  <text x="202" y="118" font-family="'Arial Black','Segoe UI',sans-serif" font-weight="900" font-size="110"
    fill="#ffffff" text-anchor="middle">${amount}</text>
</svg>`;
}

async function main() {
  // 1) load sample, erase bottom region (set alpha 0)
  const { createCanvas } = await import('canvas').catch(() => ({ createCanvas: null as never }));
  if (!createCanvas) {
    // fallback: pure-JS PNG handling via pngjs if canvas absent
    throw new Error('NEED_CANVAS');
  }
}
