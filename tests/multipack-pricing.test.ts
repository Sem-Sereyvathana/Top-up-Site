import {
  isSingleOfferBase,
  multipleOf,
  multipliedPrice,
} from "../lib/multipackPricing";

// The multi-pack price rule: set the 1x pack's price, its "Nx <offer>"
// multiples follow (Weekly Pass $1.43 -> X2 $2.86 ...). Works off the
// supplier offer pattern only, so every game gets it and Robux (gift
// cards "cat:id", Send/Quick-Login with no offer) can never cascade.
let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) console.log(`  ok  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      got ${a}\n      want ${e}`); }
}

console.log("isSingleOfferBase (which packs can drive their multiples):");
check("plain pass offer", isSingleOfferBase("weekly_pass"), true);
check("plain diamond offer", isSingleOfferBase("25_diamonds"), true);
check("bundle can't (a + b)", isSingleOfferBase("78_8_diamonds + 234_23_diamonds"), false);
check("gift card can't (cat:id)", isSingleOfferBase("roblox_id:50000_idr"), false);
check("a multiple itself can't", isSingleOfferBase("2x weekly_pass"), false);
check("empty can't", isSingleOfferBase(""), false);
check("null can't", isSingleOfferBase(null), false);
check("whitespace offer is trimmed", isSingleOfferBase("  weekly_pass  "), true);

console.log("multipleOf (spot the multiples of weekly_pass):");
check("2x weekly_pass", multipleOf("2x weekly_pass", "weekly_pass"), 2);
check("5x weekly_pass", multipleOf("5x weekly_pass", "weekly_pass"), 5);
check("3x weekly_membership", multipleOf("3x weekly_membership", "weekly_membership"), 3);
check("1x is the base itself", multipleOf("1x weekly_pass", "weekly_pass"), null);
check("wrong base doesn't match", multipleOf("2x weekly_pass", "weekly_lite"), null);
check("plain offer isn't a multiple", multipleOf("weekly_pass", "weekly_pass"), null);
check("prefix fakes don't match", multipleOf("12x weekly_pass", "2x weekly_pass"), null);
check("case-insensitive X", multipleOf("2X weekly_pass", "weekly_pass"), 2);
check("extra spaces still match", multipleOf("2x  weekly_pass", "weekly_pass"), 2);
check("null offer isn't a multiple", multipleOf(null, "weekly_pass"), null);

console.log("multipliedPrice:");
check("1.43 x2", multipliedPrice(1.43, 2), 2.86);
check("1.43 x3", multipliedPrice(1.43, 3), 4.29);
check("1.69 x2", multipliedPrice(1.69, 2), 3.38);
check("float drift cleaned (0.1+0.2)", multipliedPrice(0.145, 2), 0.29);
check("no rounding garbage (1.15 x3)", multipliedPrice(1.15, 3), 3.45);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
