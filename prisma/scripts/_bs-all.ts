import { b2gProducts } from "../../lib/bay2game";
async function main() {
  const prods = await b2gProducts("bloodstrike");
  console.log("== bloodstrike ALL ==");
  for (const h of prods) console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
}
main();
