import { b2gProducts } from "../../lib/bay2game";
async function main() {
  // Which lanes have 55/56 and at what price? Also full names.
  for (const gc of ["mlbb", "mlbb_global", "mlbb_ph", "mlbb_sgmy", "mobilelegends_kh"]) {
    try {
      const prods = await b2gProducts(gc);
      const hits = prods.filter(p => /^5[0-9]$/.test(p.name.trim()) || /55|56/.test(p.product_code));
      console.log("== " + gc);
      for (const h of hits) console.log("  " + h.product_code + " | '" + h.name + "' | $" + h.sell_price.toFixed(2));
    } catch (e: any) { console.log("== " + gc + " ERR " + e.message); }
    await new Promise(r => setTimeout(r, 400));
  }
}
main();
