import { readOffers } from "../../lib/fazercards";

async function main() {
  const offers = await readOffers("free_fire_my_sg", "topup");
  const rows = [...offers.entries()]
    .filter(([id, offer]) => /level.?up|level.?package|level_up/i.test(`${id} ${JSON.stringify(offer)}`))
    .map(([id, offer]) => ({ id, offer }));
  console.log(JSON.stringify(rows, null, 2));
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
