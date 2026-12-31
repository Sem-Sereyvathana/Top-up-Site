// Product display helpers shared by the storefront and order screens.
// Product.amount is a supplier quantity, not guaranteed to be the game's
// currency: passes, memberships, bundles, and event products can also have a
// numeric supplier quantity. Those products must be identified by their label.

// A product label wins over the game's default currency. A numeric amount is
// not enough to call a product currency: passes, memberships, packs, bundles,
// and other named benefits also have numeric supplier quantities.
const NON_CURRENCY_PACKAGE = /first[_ -]?top|first[_ -]?recharge|pass|membership|level|deal|pack|bundle|season|elite|prime|weekly|monthly|bp\s*card|special|operations|warfare|premium|battle|lucky|scratch|golden|materials|emblem|purchase|coda/i;
const CURRENCY_WORDS = /diamonds?|gems?|tokens?|coins?|cash|crystals?|shards?|zems?|uc|rp|stars?/gi;

function isMixedCurrencyLabel(name: string): boolean {
  if (!/\+/.test(name)) return false;
  const currencies = [...name.matchAll(CURRENCY_WORDS)].map((match) => match[0].toLowerCase().replace(/s$/, ""));
  return new Set(currencies).size > 1;
}

export function isNonCurrencyPackage(product: {
  name?: string | null;
  supplierOfferId?: string | null;
}): boolean {
  const name = product.name ?? "";
  return NON_CURRENCY_PACKAGE.test(`${name} ${product.supplierOfferId ?? ""}`) || isMixedCurrencyLabel(name);
}

export function packageDisplayLabel(product: {
  name: string;
  amount: number;
  bonus?: number;
  supplierOfferId?: string | null;
}, currencyName: string): string {
  if (isNonCurrencyPackage(product)) return product.name;
  const amount = Math.max(0, product.amount) + Math.max(0, product.bonus ?? 0);
  if (amount <= 0) return product.name;
  // Games mixing two real currencies carry a merged currencyName ("Coins /
  // Cash", "Crystals / B-Chips"). The product's own name knows which half it
  // delivers, so prefer that currency word over the merged shell label.
  const words = product.name.match(/\b(Coins?|Cash|Crystals?|B-Chips|ZEMS|Wild Cores?|VP|UC|RP|Gems?|Tokens?|Candies?|Minecoins?|Diamonds?|Genesis Crystals?|Oneiric Shards?|Delta Coins?|BC)\b/g);
  if (words && words.length > 0 && /\//.test(currencyName)) {
    return `${amount.toLocaleString()} ${words[words.length - 1]}`;
  }
  return `${amount.toLocaleString()} ${currencyName}`;
}

/**
 * Format a stored order line for checkout. The order API includes the
 * supplier offer id so special products are not mistaken for game currency.
 */
export function checkoutLineLabel(
  product: {
    name: string;
    amount: number;
    bonus?: number;
    quantity?: number;
    supplierOfferId?: string | null;
  },
  currencyName: string,
): string {
  const label = packageDisplayLabel(product, currencyName);
  return product.quantity && product.quantity > 1
    ? `${label} ×${product.quantity}`
    : label;
}

export function checkoutCurrencyTotal(
  products: Array<{
    name: string;
    amount: number;
    bonus?: number;
    quantity?: number;
    supplierOfferId?: string | null;
  }>,
): number | null {
  if (products.length === 0 || products.some(isNonCurrencyPackage)) return null;
  return products.reduce(
    (sum, product) =>
      sum +
      (Math.max(0, product.amount) + Math.max(0, product.bonus ?? 0)) *
        Math.max(1, product.quantity ?? 1),
    0,
  );
}
