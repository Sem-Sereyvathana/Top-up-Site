import { b2gProducts } from "../../lib/bay2game";
async function main() {
  for (const gc of ["hok", "pubgm"]) {
    console.log("== " + gc + " (ALL products) ==");
    for (const h of await b2gProducts(gc))
      console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
  }
}
main();
