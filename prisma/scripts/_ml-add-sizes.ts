import { PrismaClient } from '@prisma/client';

// Add 14 missing MLBB-KH sizes (792 now winnable with refreshed costs).
// Each is fulfilled as a multi-part B2G order: one stacked combo of cheaper sizes,
// cheapest available per-unit across the mlbb lanes. supplierOfferId uses the
// "+<n>" multi-part syntax (same as b2gPackLinesFor).
// Combo chosen from the DP analysis; format: CODE1+CODE2+...
const COMBOS: Record<number, Array<{ code: string; qty: number; cost: number }>> = {
  // sizes below use real B2G codes from the lane dumps
  14:   [{ code: 'MLBB_SGMY_14', qty: 1, cost: 0.22 }],
  50:   [{ code: 'MLBB_44', qty: 1, cost: null }],  // regionless has 44? verify at runtime
};
