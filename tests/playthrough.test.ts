import { describe, expect, it } from 'vitest';
import { runBot } from '../src/core/bot';
import { decode, encode } from '../src/core/save';
import type { ClassId } from '../src/core/types';
import { game } from './helpers';

/**
 * Parcours complet : un bot joue la partie entière (12 étages, 4 gardiens),
 * avec plusieurs compositions d’équipe. Garantit que le jeu est finissable.
 */
const comps: [ClassId[], number][] = [
  [['lame', 'gardien', 'lumen', 'arcaniste'], 7],
  [['gardien', 'lame', 'rodeuse', 'arcaniste'], 7],
  [['gardien', 'gardien', 'lumen', 'lumen'], 7],
];

describe('parcours complet par le bot', () => {
  for (const [c, seed] of comps)
    it(`finit le jeu : ${c.join(' + ')}`, () => {
      const s = game(seed, c);
      const r = runBot(s, { maxActions: 120000 });
      expect(r.finished, r.reason).toBe(true);
      expect(s.ended).toBe(true);
      expect(s.wicks).toBe(4);
      expect(s.maxFloor).toBe(12);
      // la partie est longue : des milliers de pas et des centaines de combats
      expect(r.steps).toBeGreaterThan(4000);
      expect(r.battles).toBeGreaterThan(200);
      // la sauvegarde d’une partie terminée reste lisible
      expect(decode(encode(s)).game.ended).toBe(true);
    });
  it('l’Abîme se poursuit après la fin', () => {
    const s = game(7);
    runBot(s, { maxActions: 120000 });
    const r = runBot(s, { maxActions: 30000, abyssDepth: 3 });
    expect(s.abyssBest).toBeGreaterThanOrEqual(3);
    expect(r.actions).toBeGreaterThan(0);
  });
});
