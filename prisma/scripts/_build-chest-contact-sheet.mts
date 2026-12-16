/**
 * Read-only: download a small thumbnail for every Cloudinary resource and
 * build contact sheets (grids with the public_id index printed under each
 * image) so a human/agent can identify the yellow chest numbers visually.
 */
import fs from "fs";
import path from "path";
import { v2 as cloudinary } from "cloudinary";
import sharp from "sharp";

function loadEnv() {
  const file = path.join(process.cwd(), ".env");
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}
loadEnv();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

const OUT = "cloudinary-thumbs";
const THUMB = 140; // thumbnail size in the sheet
const LABEL_H = 22;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const resources: any[] = JSON.parse(fs.readFileSync("cloudinary-resources.json", "utf8"));
  // Oldest first so sheet indices are stable
  resources.sort((a, b) => String(a.created).localeCompare(String(b.created)));

  const cols = 8;
  const perSheet = 64; // 8x8
  const sheets = Math.ceil(resources.length / perSheet);

  for (let s = 0; s < sheets; s++) {
    const batch = resources.slice(s * perSheet, (s + 1) * perSheet);
    const cells: sharp.OverlayOptions[] = [];
    for (let i = 0; i < batch.length; i++) {
      const r = batch[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const url = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/w_${THUMB},h_${THUMB},c_fit/${r.public_id}.png`;
      const buf = await sharp({ create: { width: THUMB, height: THUMB, channels: 4, background: { r: 40, g: 40, b: 48, alpha: 1 } } })
        .png()
        .toBuffer();
      let img: Buffer;
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(String(res.status));
        img = Buffer.from(await res.arrayBuffer());
      } catch {
        img = buf;
      }
      const thumb = await sharp(img).resize(THUMB, THUMB, { fit: "inside" }).png().toBuffer();
      cells.push({ input: thumb, left: col * THUMB + 4, top: row * (THUMB + LABEL_H) + 4 });
      const label = Buffer.from(
        `<svg width="${THUMB}" height="${LABEL_H}"><text x="6" y="16" font-size="14" fill="yellow" font-family="sans-serif">#${s * perSheet + i}</text></svg>`
      );
      cells.push({ input: label, left: col * THUMB + 4, top: row * (THUMB + LABEL_H) + THUMB });
    }
    const rows = Math.ceil(batch.length / cols);
    await sharp({
      create: { width: cols * (THUMB + 8), height: rows * (THUMB + LABEL_H + 8), channels: 4, background: { r: 25, g: 25, b: 30, alpha: 1 } },
    })
      .composite(cells)
      .png()
      .toFile(path.join(OUT, `sheet-${s}.png`));
    console.log(`sheet-${s}.png: ${batch.length} images`);
  }
  // index for cross-reference
  fs.writeFileSync(
    path.join(OUT, "index.json"),
    resources.map((r, i) => ({ i, public_id: r.public_id, version: r.version, created: r.created, w: r.w, h: r.h }))
      .map((x) => JSON.stringify(x))
      .join("\n"),
    "utf8"
  );
  console.log(`index: ${resources.length} entries -> ${OUT}/index.json`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
