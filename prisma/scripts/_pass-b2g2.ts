import { b2gProducts } from "../../lib/bay2game";
const RE = /pass|weekly|monthly|membership|elite|bundle|twilight|lite|deal|card/i;
async function main() {
  for (const gc of ["mlbb", "mlbb_exclusive", "mlbb_sgmy", "mlbb_br", "mlbb_ru", "mlbb_tr", "freefire_sg", "freefire_bonus", "freefire_th", "freefire_bd", "mcgg_my", "mcgg_ph", "mcgg_ru"]) {
    try {
      const prods = await b2gProducts(gc);
      const hits = prods.filter(p => RE.test(p.name));
      if (hits.length) {
        console.log("== " + gc);
        for (const h of hits) console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
      }
    } catch (e: any) {
      console.log("== " + gc + " ERROR: " + e.message);
    }
    await new Promise(r => setTimeout(r, 400));
  }
}
main();
