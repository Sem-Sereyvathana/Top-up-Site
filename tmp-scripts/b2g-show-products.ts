import { b2gProducts } from "../lib/bay2game";

async function main() {
  const code = process.argv[2];
  if (!code) { console.error("usage: npx tsx --env-file=.env tmp-scripts/b2g-show-products.ts <game_code>"); process.exit(1); }
  const prods = await b2gProducts(code);
  console.log(`${code} products (${prods.length}):`);
  for (const p of prods) console.log(p.product_code.padEnd(40), p.name.padEnd(34), p.sell_price.toFixed(2));
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
