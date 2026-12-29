import { b2gProducts } from "../../lib/bay2game";
async function main() {
  for (const gc of ["magic_chess_gogo", "mcgg_my", "mcgg_ph", "mcgg_ru", "magic_chest_gogo"]) {
    try {
      const prods = await b2gProducts(gc);
      console.log("== " + gc + " (" + prods.length + ")");
      for (const h of prods.slice(0, 40)) console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
    } catch (e: any) { console.log("== " + gc + " ERR " + e.message); }
    await new Promise(r => setTimeout(r, 400));
  }
}
main();
