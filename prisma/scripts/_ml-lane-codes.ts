import { b2gProducts } from "../../lib/bay2game";
async function main() {
  // Verify exact codes we plan to use exist on their lanes
  const need: Record<string, string[]> = {
    mlbb: ['MLBB_44', 'MLBB_55', 'MLBB_86', 'MLBB_165', 'MLBB_565', 'MLBB_1756'],
    mlbb_global: ['MLBB_GLOBAL_5', 'MLBB_GLOBAL_28', 'MLBB_GLOBAL_44', 'MLBB_GLOBAL_59', 'MLBB_GLOBAL_85', 'MLBB_GLOBAL_165', 'MLBB_GLOBAL_240', 'MLBB_GLOBAL_275', 'MLBB_GLOBAL_568', 'MLBB_GLOBAL_875', 'MLBB_GLOBAL_2010', 'MLBB_GLOBAL_4830'],
    mlbb_ph: ['MLBB_PH_11', 'MLBB_PH_22', 'MLBB_PH_55', 'MLBB_PH_112', 'MLBB_PH_145', 'MLBB_PH_165', 'MLBB_PH_223', 'MLBB_PH_275', 'MLBB_PH_565', 'MLBB_PH_570', 'MLBB_PH_738', 'MLBB_PH_962', 'MLBB_PH_1163', 'MLBB_PH_1499', 'MLBB_PH_2398', 'MLBB_PH_2968', 'MLBB_PH_3897', 'MLBB_PH_6042', 'MLBB_PH_12084'],
    mlbb_sgmy: ['MLBB_SGMY_14', 'MLBB_SGMY_28', 'MLBB_SGMY_55', 'MLBB_SGMY_140', 'MLBB_SGMY_275', 'MLBB_SGMY_565', 'MLBB_SGMY_1470'],
  };
  for (const [gc, codes] of Object.entries(need)) {
    const prods = await b2gProducts(gc);
    const map = new Map(prods.map(p => [p.product_code, p.sell_price]));
    console.log('== ' + gc);
    for (const c of codes) console.log(`  ${c}: ${map.has(c) ? '$' + map.get(c)!.toFixed(2) : 'MISSING'}`);
    await new Promise(r => setTimeout(r, 400));
  }
}
main();
