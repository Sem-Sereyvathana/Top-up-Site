import { b2gProducts } from "../../lib/bay2game";
async function main() {
  for (const gc of ["bloodstrike", "bloodstrikeme"]) {
    const prods = await b2gProducts(gc);
    console.log("== " + gc);
    for (const h of prods.filter(x => /pass|deal/i.test(x.name))) console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
  }
}
main();
