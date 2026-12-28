import { b2gProducts } from "../lib/bay2game";

async function main() {
  const prods = await b2gProducts("freefire_id");
  const zero = prods.filter((p) => p.sell_price === 0);
  const paid = prods.filter((p) => p.sell_price > 0);
  console.log(`freefire_id: ${prods.length} total | $0.00: ${zero.length} | priced: ${paid.length}`);
  console.log("\nStatus field on $0.00 products:");
  for (const p of zero.slice(0, 10)) console.log(p.product_code.padEnd(20), p.name.padEnd(24), p.sell_price.toFixed(2), "status=" + p.status);
  console.log("\nStatus field on priced products:");
  for (const p of paid.slice(0, 10)) console.log(p.product_code.padEnd(20), p.name.padEnd(24), p.sell_price.toFixed(2), "status=" + p.status);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
