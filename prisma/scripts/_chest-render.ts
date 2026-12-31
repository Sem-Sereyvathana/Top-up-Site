// Generates a chest-with-diamonds package logo (sample style: image copy 40.png).
// v3: reshaped chest (open lid + big diamond pile), number centered under chest.
// Usage: npx tsx prisma/scripts/_chest-render.ts "500"
import { Resvg } from '@resvg/resvg-js';
import * as fs from 'fs';

const amount = process.argv[2] ?? '500';

function svgFor(amount: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="lidG" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffedaf"/>
      <stop offset="0.35" stop-color="#ffce55"/>
      <stop offset="0.7" stop-color="#eda41b"/>
      <stop offset="1" stop-color="#a86c08"/>
    </linearGradient>
    <linearGradient id="lidInner" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8a5405"/>
      <stop offset="1" stop-color="#6f4203"/>
    </linearGradient>
    <linearGradient id="boxG" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe394"/>
      <stop offset="0.25" stop-color="#f6b93c"/>
      <stop offset="0.6" stop-color="#e08e10"/>
      <stop offset="1" stop-color="#8a5406"/>
    </linearGradient>
    <linearGradient id="rimG" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff7d6"/>
      <stop offset="0.5" stop-color="#ffc93f"/>
      <stop offset="1" stop-color="#b87508"/>
    </linearGradient>
    <linearGradient id="strapG" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffdf80"/>
      <stop offset="0.5" stop-color="#d9930f"/>
      <stop offset="1" stop-color="#8a5405"/>
    </linearGradient>
    <radialGradient id="gemFace" cx="0.32" cy="0.28" r="0.9">
      <stop offset="0" stop-color="#eafcff"/>
      <stop offset="0.35" stop-color="#7fd6fa"/>
      <stop offset="0.75" stop-color="#2ba3e8"/>
      <stop offset="1" stop-color="#1160a5"/>
    </radialGradient>
    <radialGradient id="gemDark" cx="0.35" cy="0.3" r="0.9">
      <stop offset="0" stop-color="#a8ecff"/>
      <stop offset="0.5" stop-color="#2f9fdd"/>
      <stop offset="1" stop-color="#0d4f8c"/>
    </radialGradient>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="7" stdDeviation="11" flood-color="#000" flood-opacity="0.3"/>
    </filter>
  </defs>

  <g filter="url(#soft)">
    <!-- ============ LID (open, tilted back) ============ -->
    <g transform="translate(256,168) rotate(-9)">
      <!-- lid top face -->
      <path d="M -122 6 Q -130 -52 -58 -66 Q 14 -78 100 -50 Q 132 -38 126 4 Q 122 30 86 26 L -98 22 Q -120 22 -122 6 Z"
        fill="url(#lidG)" stroke="#7a4a04" stroke-width="7" stroke-linejoin="round"/>
      <!-- inner lip (dark opening edge) -->
      <path d="M -98 22 L 86 26 Q 112 26 118 8 L 118 14 Q 112 32 88 32 L -100 28 Q -120 28 -122 10 Z"
        fill="url(#lidInner)" opacity="0.9"/>
      <!-- plank seams -->
      <path d="M -96 10 Q -102 -40 -50 -56" fill="none" stroke="#b97b12" stroke-width="3" opacity="0.5"/>
      <path d="M -48 12 Q -54 -48 -6 -62" fill="none" stroke="#b97b12" stroke-width="3" opacity="0.5"/>
      <path d="M 6 14 Q 0 -52 48 -60" fill="none" stroke="#a86c0d" stroke-width="3" opacity="0.45"/>
      <path d="M 60 16 Q 58 -38 96 -46" fill="none" stroke="#a86c0d" stroke-width="3" opacity="0.45"/>
      <!-- grain -->
      <path d="M -80 -26 Q -40 -42 10 -44" fill="none" stroke="#d99a1e" stroke-width="2" opacity="0.45"/>
      <path d="M -50 -8 Q 10 -24 80 -20" fill="none" stroke="#d99a1e" stroke-width="2" opacity="0.35"/>
      <!-- glossy highlight -->
      <path d="M -88 -44 Q -24 -64 72 -46" fill="none" stroke="#fff6cf" stroke-width="7" stroke-linecap="round" opacity="0.8"/>
      <path d="M -52 -56 Q 4 -68 56 -56" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
      <!-- gold front band on lid -->
      <path d="M -122 -4 Q -118 -38 -62 -52 L 92 -46 Q 128 -36 126 -6 L 118 -6 Q 120 -28 86 -38 L -58 -44 Q -110 -32 -114 -4 Z"
        fill="#ffe08a" stroke="#a86c0d" stroke-width="2.5" opacity="0.95"/>
    </g>

    <!-- ============ DIAMOND PILE (overflowing above rim) ============ -->
    <g>
      <!-- back row (dark) -->
      <polygon points="180,196 192,178 204,196 192,206" fill="url(#gemDark)" stroke="#0c4a82" stroke-width="2.5"/>
      <polygon points="300,182 312,164 324,182 312,192" fill="url(#gemDark)" stroke="#0c4a82" stroke-width="2.5"/>
      <polygon points="206,182 218,164 230,182 218,192" fill="url(#gemDark)" stroke="#0c4a82" stroke-width="2.5"/>
      <polygon points="276,190 288,172 300,190 288,200" fill="url(#gemDark)" stroke="#0c4a82" stroke-width="2.5"/>
      <!-- top peaks -->
      <polygon points="232,168 246,146 260,168 246,178" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
      <polygon points="262,160 274,142 286,160 274,170" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
      <!-- mid/front rows -->
      <polygon points="196,214 212,192 228,214 212,224" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
      <polygon points="230,206 246,184 262,206 246,216" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
      <polygon points="262,210 278,188 294,210 278,220" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
      <polygon points="294,198 308,178 322,198 308,208" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
      <polygon points="214,190 228,170 242,190 228,200" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
      <!-- facets (lighter top halves) -->
      <polygon points="246,146 260,168 246,168 232,168" fill="#cdf4ff" opacity="0.55"/>
      <polygon points="274,142 286,160 274,160 262,160" fill="#cdf4ff" opacity="0.55"/>
      <polygon points="212,192 228,214 212,214 196,214" fill="#cdf4ff" opacity="0.5"/>
      <polygon points="246,184 262,206 246,206 230,206" fill="#cdf4ff" opacity="0.5"/>
      <polygon points="278,188 294,210 278,210 262,210" fill="#cdf4ff" opacity="0.5"/>
      <polygon points="308,178 322,198 308,198 294,198" fill="#cdf4ff" opacity="0.5"/>
      <polygon points="228,170 242,190 228,190 214,190" fill="#cdf4ff" opacity="0.5"/>
      <!-- glints -->
      <path d="M 250 154 l 3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 Z" fill="#ffffff" opacity="0.95"/>
      <path d="M 306 170 l 2.2 5 5 2.2 -5 2.2 -2.2 5 -2.2 -5 -5 -2.2 5 -2.2 Z" fill="#ffffff" opacity="0.85"/>
      <path d="M 224 186 l 2 4.4 4.4 2 -4.4 2 -2 4.4 -2 -4.4 -4.4 -2 4.4 -2 Z" fill="#ffffff" opacity="0.8"/>
    </g>

    <!-- ============ CHEST BODY ============ -->
    <path d="M 148 222 Q 144 296 156 346 Q 160 372 196 377 L 316 377 Q 352 372 356 346 Q 368 296 364 222 Z"
      fill="url(#boxG)" stroke="#7a4a04" stroke-width="7" stroke-linejoin="round"/>
    <!-- body shading -->
    <path d="M 156 226 Q 152 300 162 348 Q 165 362 180 370 L 194 374 Q 172 366 170 340 Q 162 296 166 228 Z"
      fill="#6f4203" opacity="0.3"/>
    <path d="M 356 226 Q 360 300 350 348 Q 347 362 332 370 L 318 374 Q 340 366 342 340 Q 350 296 346 228 Z"
      fill="#6f4203" opacity="0.3"/>
    <ellipse cx="256" cy="296" rx="50" ry="58" fill="#ffe9a8" opacity="0.16"/>
    <!-- vertical plank seams -->
    <path d="M 204 230 Q 202 300 204 372" fill="none" stroke="#a86c0d" stroke-width="2.5" opacity="0.45"/>
    <path d="M 308 230 Q 310 300 308 372" fill="none" stroke="#a86c0d" stroke-width="2.5" opacity="0.45"/>
    <!-- horizontal grain -->
    <path d="M 160 310 Q 256 322 352 310" fill="none" stroke="#a86c0d" stroke-width="2.5" opacity="0.3"/>
    <path d="M 158 342 Q 256 352 354 342" fill="none" stroke="#a86c0d" stroke-width="2.5" opacity="0.25"/>
    <!-- gold rim band -->
    <rect x="142" y="214" width="228" height="28" rx="14" fill="url(#rimG)" stroke="#7a4a04" stroke-width="6"/>
    <path d="M 152 224 Q 256 216 360 224" fill="none" stroke="#fff7d6" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
    <!-- corner straps -->
    <path d="M 172 246 L 168 372" stroke="url(#strapG)" stroke-width="11" stroke-linecap="round"/>
    <path d="M 172 246 L 168 372" stroke="#6f4203" stroke-width="2.5" stroke-linecap="round" opacity="0.4"/>
    <path d="M 340 246 L 344 372" stroke="url(#strapG)" stroke-width="11" stroke-linecap="round"/>
    <path d="M 340 246 L 344 372" stroke="#6f4203" stroke-width="2.5" stroke-linecap="round" opacity="0.4"/>
    <!-- rivets -->
    <circle cx="170" cy="264" r="3.5" fill="#8a5405"/>
    <circle cx="169" cy="336" r="3.5" fill="#8a5405"/>
    <circle cx="342" cy="264" r="3.5" fill="#8a5405"/>
    <circle cx="343" cy="336" r="3.5" fill="#8a5405"/>
    <!-- lock -->
    <rect x="241" y="240" width="30" height="34" rx="8" fill="#6f4203" stroke="#4f2f02" stroke-width="3"/>
    <rect x="245" y="244" width="22" height="11" rx="4" fill="#a8781c"/>
    <circle cx="256" cy="262" r="6" fill="#ffe08a" stroke="#4f2f02" stroke-width="2"/>
  </g>

  <!-- ============ SPILLED DIAMONDS bottom-left ============ -->
  <g>
    <polygon points="112,392 128,370 144,392 128,402" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
    <polygon points="128,370 144,392 128,392 112,392" fill="#cdf4ff" opacity="0.5"/>
    <polygon points="142,400 156,382 170,400 156,410" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
    <polygon points="156,382 170,400 156,400 142,400" fill="#cdf4ff" opacity="0.5"/>
    <polygon points="100,362 112,346 124,362 112,372" fill="url(#gemFace)" stroke="#0e5a9e" stroke-width="2.5"/>
    <polygon points="112,346 124,362 112,362 100,362" fill="#cdf4ff" opacity="0.5"/>
    <path d="M 134 376 l 2.4 5.4 5.4 2.4 -5.4 2.4 -2.4 5.4 -2.4 -5.4 -5.4 -2.4 5.4 -2.4 Z" fill="#ffffff" opacity="0.9"/>
  </g>

  <!-- ============ AMOUNT (centered) ============ -->
  <g transform="translate(256,452)">
    <text x="0" y="0" font-family="'Arial Black','Segoe UI',sans-serif" font-weight="900" font-size="88"
      fill="#ffffff" stroke="#12233f" stroke-width="13" stroke-linejoin="round" paint-order="stroke" text-anchor="middle">${amount}</text>
    <text x="0" y="0" font-family="'Arial Black','Segoe UI',sans-serif" font-weight="900" font-size="88"
      fill="#ffffff" text-anchor="middle">${amount}</text>
  </g>
</svg>`;
}

const svg = svgFor(amount);
const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 512 } });
const png = resvg.render().asPng();
const out = `data/chest-test-500.png`;
fs.writeFileSync(out, png);
console.log('wrote', out, png.length, 'bytes');
