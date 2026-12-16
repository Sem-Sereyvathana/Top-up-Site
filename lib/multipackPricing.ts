// Multi-pack price sync — the rule behind the admin Products page:
//
//   setting the SINGLE (1x) pack's price re-prices its quantity multiples:
//   Weekly Pass -> $1.43 makes "2x weekly_pass" $2.86, "3x weekly_pass"
//   $4.29, and so on (same rule the owner prices them by).
//
// A "multiple" is any product in the same game whose supplierOfferId is
// "Nx <base>" — exactly how FazerCards passes are bought (N separate
// supplier orders), so the pack's cost scales by N too and margins are
// preserved. The rule matches the OFFER pattern, not the game, so it covers
// Mobile Legends, Free Fire and any future game whose packs are stored the
// same way. Robux games are excluded by construction: Robux Send / Quick
// Log-In packs have no supplier offer at all, and Robux Gift Cards are
// "category:card_id", which can never be a base or a multiple.

/** Can this pack's price drive its multiples? Only a lone plain offer can. */
export function isSingleOfferBase(
  supplierOfferId: string | null | undefined
): boolean {
  const base = (supplierOfferId || "").trim();
  return (
    base.length > 0 &&
    !base.includes("+") && // bundle ("78_8 + 234_23")
    !base.includes(":") && // gift card ("roblox_id:50000_idr")
    !/^\d+\s*x\s+/i.test(base) // a multiple itself ("2x weekly_pass")
  );
}

/**
 * Which multiple of `base` the offer `offerId` is (2 for "2x weekly_pass"),
 * or null when it isn't one. "1x <base>" is the base itself, not a multiple.
 */
export function multipleOf(
  offerId: string | null | undefined,
  base: string
): number | null {
  const escaped = base.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^(\\d+)x\\s+${escaped}$`, "i").exec(
    (offerId || "").trim()
  );
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 2 ? n : null;
}

/** N packs cost N × the single price, rounded to cents (float-safe). */
export function multipliedPrice(baseUsd: number, n: number): number {
  return Math.round(baseUsd * n * 100) / 100;
}
