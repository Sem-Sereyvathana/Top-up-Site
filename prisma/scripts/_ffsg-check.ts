import { b2gProducts } from "../../lib/bay2game";
async function main() {
  const prods = await b2gProducts("freefire_sg");
  for (const h of prods) console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
}
main();
