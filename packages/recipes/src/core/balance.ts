/** What one dish gives one person at its written size. */
export interface Portion { energy: number; protein: number }
export interface BalanceTargets { energy: number; protein?: number }

const [MIN, MAX, STEP] = [0.5, 1.8, 0.05];

/** How far totals are from the targets; 0 is perfect. Too little protein counts, extra hardly does. */
export function miss(total: Portion, t: BalanceTargets): number {
  const e = (total.energy - t.energy) / t.energy;
  const p = t.protein ? (total.protein - t.protein) / t.protein : 0;
  return e * e + (p < 0 ? p * p : 0.05 * p * p);
}

export const add = (list: Portion[]): Portion =>
  list.reduce((a, b) => ({ energy: a.energy + b.energy, protein: a.protein + b.protein }), { energy: 0, protein: 0 });

/** Sizes for each dish that bring the day closest to its targets, while staying near the written size. */
export function balance(dishes: Portion[], targets: BalanceTargets, fixed: Portion = { energy: 0, protein: 0 }): number[] {
  const sizes = dishes.map(() => 1);
  const cost = () => miss(add([fixed, ...dishes.map((d, i) => ({ energy: d.energy * sizes[i]!, protein: d.protein * sizes[i]! }))]), targets)
    + 0.002 * sizes.reduce((n, s) => n + (s - 1) ** 2, 0);
  let best = cost();
  for (let improved = true; improved;) {
    improved = false;
    const attempt = (change: () => void) => {
      const before = [...sizes];
      change();
      const c = sizes.every((s) => s >= MIN - 1e-9 && s <= MAX + 1e-9) ? cost() : Infinity;
      if (c < best - 1e-9) {
        best = c;
        improved = true;
      } else before.forEach((s, i) => { sizes[i] = s; });
    };
    for (let i = 0; i < sizes.length; i++) {
      for (const d of [STEP, -STEP, 4 * STEP, -4 * STEP]) attempt(() => { sizes[i]! += d; });
      // Trading size between two dishes is what moves protein without moving calories.
      for (let j = 0; j < sizes.length; j++) if (i !== j) attempt(() => { sizes[i]! += STEP; sizes[j]! -= STEP; });
    }
  }
  return sizes.map((s) => Math.round(s * 100) / 100);
}
