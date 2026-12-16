/**
 * Read-only: list every Cloudinary resource (public id, size, date) so we can
 * identify the yellow diamond-chest images and their numbers.
 */
import fs from "fs";
import path from "path";
import { v2 as cloudinary } from "cloudinary";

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

async function main() {
  const all: any[] = [];
  let nextCursor: string | undefined;
  do {
    const res = await cloudinary.api.resources({
      max_results: 500,
      next_cursor: nextCursor,
      resource_type: "image",
    });
    all.push(...res.resources);
    nextCursor = res.next_cursor;
  } while (nextCursor);

  const rows = all.map((r: any) => ({
    public_id: r.public_id,
    version: r.version,
    format: r.format,
    w: r.width,
    h: r.height,
    bytes: r.bytes,
    created: r.created_at,
  }));
  const out = "cloudinary-resources.json";
  fs.writeFileSync(out, JSON.stringify(rows, null, 1));
  console.log(`saved ${rows.length} resources`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
