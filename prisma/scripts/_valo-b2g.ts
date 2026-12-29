import { b2gProducts } from "../../lib/bay2game";
async function main() {
  for (const gc of ["valorant_id", "valorant_vn", "valorant_ph", "valorant_sg", "valorant_my", "valorant_th"]) {
    try {
      const prods = await b2gProducts(gc);
      console.log("== " + gc + " (" + prods.length + ")");
      for (const h of prods) console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
    } catch (e: any) { console.log("== " + gc + " ERR " + e.message); }
    await new Promise(r => setTimeout(r, 400));
  }
}
main();
