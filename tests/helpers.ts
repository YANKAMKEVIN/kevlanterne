import { newGame } from '../src/core/state';
import type { ClassId, GameState } from '../src/core/types';
import { Rng } from '../src/core/rng';
import type { BattleCtx } from '../src/core/combat';

export const PARTY: ClassId[] = ['lame', 'gardien', 'lumen', 'arcaniste'];

export function game(seed = 1, party: ClassId[] = PARTY): GameState {
  return newGame({ seed, party: party.map((cls, i) => ({ cls, name: `H${i}` })) });
}

export function ctx(seed = 1): BattleCtx {
  return { rng: new Rng(seed), useItem: () => true, spendLueur: () => true, dark: false };
}
