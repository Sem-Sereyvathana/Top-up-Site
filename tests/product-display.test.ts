import { checkoutCurrencyTotal, checkoutLineLabel, isNonCurrencyPackage, packageDisplayLabel } from "../lib/productDisplay";

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) console.log(`  ok  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      got ${JSON.stringify(actual)}\n      want ${JSON.stringify(expected)}`); }
}

check("weekly pass is not currency", isNonCurrencyPackage({ name: "Weekly Pass" }), true);
check("value pack is not currency", isNonCurrencyPackage({ name: "Honor Point Value Pack" }), true);
check("level up package is not currency", isNonCurrencyPackage({ name: "Level Up Package — Level 20" }), true);
check("plain diamonds are currency", isNonCurrencyPackage({ name: "100 Diamonds" }), false);
check("mixed gems and tokens stay named", packageDisplayLabel({ name: "1600 Gems + 75 Tokens", amount: 1600, bonus: 75 }, "Gems"), "1600 Gems + 75 Tokens");
check("plain currency uses amount plus bonus", packageDisplayLabel({ name: "300 + 30 Oneiric Shard", amount: 300, bonus: 30 }, "Oneiric Shard"), "330 Oneiric Shard");
check(
  "checkout total uses the configured game currency",
  checkoutCurrencyTotal([
    { name: "78 + 8 Diamonds", amount: 78, bonus: 8, quantity: 1 },
    { name: "19 Diamonds", amount: 19, bonus: 0, quantity: 1 },
  ]),
  105,
);
check(
  "checkout line includes bonus and quantity",
  checkoutLineLabel({ name: "78 + 8 Diamonds", amount: 78, bonus: 8, quantity: 2 }, "Diamonds"),
  "86 Diamonds ×2",
);
check(
  "special checkout packages stay named",
  checkoutCurrencyTotal([{ name: "Weekly Pass", amount: 1, bonus: 0, quantity: 1 }]),
  null,
);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
