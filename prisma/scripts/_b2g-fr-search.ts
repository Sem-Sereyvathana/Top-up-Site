import { b2gProducts } from "../../lib/bay2game";
async function main() {
  // search all mlbb-ish lanes for first-top-up / recharge / bonus pack patterns
  for (const gc of ["mobilelegends_kh", "mlbb_global", "mlbb", "mlbb_exclusive", "mlbb_sgmy", "mlbb_ph", "mlbb_br", "mlbb_tr", "mlbb_ru"]) {
    try {
      const prods = await b2gProducts(gc);
      const hits = prods.filter(p => /first|recharge|bonus|\+\s*\d|top.?up/i.test(p.name));
      if (hits.length) {
        console.log("== " + gc);
        for (const h of hits) console.log("  " + h.product_code + " | " + h.name + " | $" + h.sell_price.toFixed(2));
      }
    } catch (e: any) { console.log("== " + gc + " ERR " + e.message); }
    await new Promise(r => setTimeout(r, 400));
  }
}
main();
