import { b2gCategories } from "../lib/bay2game";

async function main() {
  const cats = await b2gCategories();
  console.log("ALL BAY2GAME CATEGORIES (" + cats.length + "):");
  for (const c of cats) console.log(c.game_code.padEnd(32), c.name);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
