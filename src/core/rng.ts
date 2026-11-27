/**
 * Générateur pseudo-aléatoire déterministe (mulberry32).
 * L'état tient dans un entier : il se sauvegarde avec la partie, donc un
 * chargement reproduit exactement les mêmes tirages.
 */
export class Rng {
  constructor(public state: number) {
    this.state = state >>> 0;
  }

  /** Flottant dans [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Entier dans [lo, hi] inclus. */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(arr: readonly T[]): T {
    if (arr.length === 0) throw new Error('pick sur tableau vide');
    return arr[Math.floor(this.next() * arr.length)] as T;
  }

  /** Tirage pondéré : `weights[i]` est le poids de `items[i]`. */
  weighted<T>(items: readonly T[], weights: readonly number[]): T {
    const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
    if (total <= 0) return this.pick(items);
    let r = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      r -= Math.max(0, weights[i] ?? 0);
      if (r < 0) return items[i] as T;
    }
    return items[items.length - 1] as T;
  }

  /** Variation multiplicative autour de 1 (ex. 0.1 → [0.9, 1.1]). */
  spread(amount: number): number {
    return 1 - amount + this.next() * amount * 2;
  }
}

export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
