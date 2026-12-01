import { blockAt, getFloor } from './floor';
import type { GameState } from './types';
import { DIR_DX, DIR_DY } from './types';

/**
 * Premier geste guidé : au tout premier passage dans le Puits, une main montre
 * la commande à toucher (avancer, ou pivoter si un mur barre la route). Le
 * guidage s’arrête au premier pas et ne revient plus : le drapeau `guide` est
 * gardé dans la sauvegarde.
 */
export type GuideTarget = 'fwd' | 'turnR';

/** Clé du drapeau de la partie posé une fois le premier pas fait. */
export const GUIDE_FLAG = 'guide';

/** Ce que la main doit désigner, ou rien si le guidage est terminé ou hors sujet. */
export function guideTarget(s: GameState): GuideTarget | null {
  if (s.flags[GUIDE_FLAG] || s.location.kind !== 'dungeon' || s.stats.steps > 0) return null;
  const { floor, x, y, dir } = s.location;
  const f = getFloor(floor, s.abyssSeed);
  return blockAt(s, f, x + (DIR_DX[dir] ?? 0), y + (DIR_DY[dir] ?? 0)) ? 'turnR' : 'fwd';
}

/** Après une action : le premier pas fait, on retient que le guidage est fini. Renvoie vrai s’il vient de finir. */
export function settleGuide(s: GameState): boolean {
  if (s.flags[GUIDE_FLAG] || s.stats.steps === 0) return false;
  s.flags[GUIDE_FLAG] = true;
  return true;
}

/** Consigne qui accompagne la main, et son équivalent au clavier. */
export function guideHint(t: GuideTarget): { touch: string; keys: string } {
  return t === 'fwd' ? { touch: 'Touchez ▲ pour avancer', keys: 'ou Z, ↑ au clavier' } : { touch: 'Un mur : touchez ↻ pour pivoter', keys: 'ou E, → au clavier' };
}

/** Main fantôme (index pointé vers le haut), dessinée dans une boîte de 64 × 64. */
export const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';
