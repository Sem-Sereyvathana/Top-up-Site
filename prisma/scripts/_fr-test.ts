import { isFirstTopUpProduct } from '../../lib/utils';

async function main() {
  console.log('MLBB_55 + FR name:', isFirstTopUpProduct('MLBB_55', '50 + 50 Diamond (First Top-Up Bonus)'));
  console.log('MLBB_55 + plain name:', isFirstTopUpProduct('MLBB_55', '55 Diamond'));
  console.log('fazer FR:', isFirstTopUpProduct('50_5_diamonds_first_top_up_bonus', '55 Diamond'));
  console.log('combo spec:', isFirstTopUpProduct('MLBB_165+MLBB_PH_5', '150 + 150 Diamond (First Top-Up Bonus)'));
}
main();
