import { b2gProducts } from "../../lib/bay2game";
async function main() {
  for (const gc of ["growtopia", "8_ball_pool", "league_of_legends_kh", "wild_rift_kh", "freefire_vn"]) {
    try {
      const prods = await b2gProducts(gc);
      console.log("== " + gc + " (" + prods.length + ")");
      for (const h of prods) console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
    } catch (e: any) { console.log("== " + gc + " ERR " + e.message); }
    await new Promise(r => setTimeout(r, 400));
  }
}
main();
