// Bay2Game game codes known to this deployment (written by the catalog sync,
// prisma/scripts/b2g-catalog-sync.ts). A static mirror so fulfillment can
// route without a DB hit; the sync script and this list must stay in sync.
export const BAY2GAME_CODES = new Set([
  "8_ball_pool",
  "bloodstrike",
  "deltaforce",
  "freefire_bonus",
  "freefire_id",
  "freefire_kh",
  "freefire_sgmy",
  "freefire_vn",
  "growtopia",
  "hok",
  "league_of_legends_kh",
  "magic_chess_gogo",
  "mlbb_global",
  "mlbb_ph",
  "mobilelegends_kh",
  "pubgm",
  "sausage_man",
  "Stumble_Guys",
  "telegram",
  "valorant_kh",
  "wild_rift_kh",
  "zepeto",
]);

export function b2gKnownCodes(): Set<string> {
  return BAY2GAME_CODES;
}
