import { b2gProducts } from "../../lib/bay2game";
const RE = /pass|weekly|monthly|membership|elite|bundle|twilight|lite|deal|card|coda/i;
async function main() {
  for (const gc of ["mlbb_global", "mobilelegends_kh", "mlbb_ph", "freefire_kh", "freefire_sgmy", "freefire_id", "freefire_vn", "hok", "pubgm", "bloodstrike", "deltaforce", "magic_chess_gogo"]) {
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
