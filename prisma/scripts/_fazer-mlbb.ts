import { isFazerConfigured, readOffers } from '../../lib/fazercards';

async function main() {
  console.log('configured:', isFazerConfigured());
  const offers = await readOffers('mobile_legends_global', 'topup');
  console.log('offers:', offers ? offers.size : null);
  if (offers) {
    let i = 0;
    for (const [k, v] of offers) {
      console.log(k, '=', v.cost);
      if (++i > 30) break;
    }
  }
}
main();
