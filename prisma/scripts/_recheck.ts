import { b2gProducts } from "../../lib/bay2game";
const RE_HOK = /token/i;
const RE_PUBG = /uc|coin/i;
async function main() {
  console.log("== hok (tokens) ==");
  for (const h of (await b2gProducts("hok")).filter(p => RE_HOK.test(p.name)))
    console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
  console.log("== pubgm (uc/wow) ==");
  for (const h of (await b2gProducts("pubgm")).filter(p => RE_PUBG.test(p.name)))
    console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
}
main();
