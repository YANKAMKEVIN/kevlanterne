import { describe, expect, it } from 'vitest';
import { createBattle } from '../src/core/combat';
import { xpForLevel } from '../src/core/heroes';
import { BOSS_TITLE, defeatReason, foeNames, LOSE_TITLE, nextReward, performanceLine, resultLines, victoryTitle, WIN_TITLES } from '../src/core/praise';
import type { BattleOutcome } from '../src/core/battleFlow';
import { game } from './helpers';

const battle = (foes = [{ id: 'rat' }, { id: 'rat' }, { id: 'crabe' }]) => {
  const s = game();
  return { s, b: createBattle(s.party, foes, 'normal') };
};
const outcome = (o: Partial<BattleOutcome> = {}): BattleOutcome => ({ result: 'win', xp: 10, gold: 5, shards: 0, items: [], levelUps: [], ...o });

describe('titres de victoire', () => {
  it('6 à 8 titres, tous différents, en français', () => {
    expect(WIN_TITLES.length).toBeGreaterThanOrEqual(6);
    expect(WIN_TITLES.length).toBeLessThanOrEqual(8);
    expect(new Set(WIN_TITLES).size).toBe(WIN_TITLES.length);
  });
  it('deux combats de suite n’ont pas le même titre ; le même combat garde le sien', () => {
    for (let n = 0; n < 20; n++) expect(victoryTitle(n)).not.toBe(victoryTitle(n + 1));
    expect(victoryTitle(7)).toBe(victoryTitle(7));
    expect(new Set(Array.from({ length: 16 }, (_, n) => victoryTitle(n))).size).toBe(WIN_TITLES.length);
  });
  it('un gardien a son propre titre', () => {
    expect(victoryTitle(3, true)).toBe(BOSS_TITLE);
  });
});

describe('phrase de performance', () => {
  it('nomme le nombre d’ennemis, les tours et l’absence de perte', () => {
    const { b } = battle();
    b.round = 4;
    for (const f of b.fighters) if (f.side === 'foe') f.hp = 0;
    expect(performanceLine(b)).toBe('3 ennemis vaincus en 4 tours, sans un seul héros à terre.');
  });
  it('dit les héros tombés et l’embuscade', () => {
    const { b } = battle([{ id: 'rat' }]);
    b.round = 1;
    b.ambush = 'foes';
    const hero = b.fighters.find((f) => f.side === 'hero');
    if (hero) hero.hp = 0;
    expect(performanceLine(b)).toBe('1 ennemi vaincu en 1 tour, malgré l’embuscade, avec 1 héros à terre.');
  });
  it('regroupe les adversaires du même nom', () => {
    const { b } = battle();
    expect(foeNames(b)).toBe('2 × Rat de saumure, Crabe-lanterne');
  });
});

describe('défaite', () => {
  it('dit pourquoi : qui reste debout, et la lanterne éteinte', () => {
    const { b } = battle();
    const rat = b.fighters.find((f) => f.name === 'Rat de saumure');
    if (rat) rat.hp = 0;
    const why = defeatReason(b, true);
    expect(why).toContain('Rat de saumure, Crabe-lanterne');
    expect(why).toContain('lanterne était éteinte');
    expect(defeatReason(b, false)).toContain('auberge');
  });
  it('carte courte : pas de prochaine récompense', () => {
    const { s, b } = battle();
    const r = resultLines(outcome({ result: 'lose', gold: -10 }), b, { party: s.party, wicks: 0, dark: false, battleNo: 3 });
    expect(r.title).toBe(LOSE_TITLE);
    expect(r.next).toBeNull();
  });
});

describe('prochaine récompense (affichée en dernier)', () => {
  it('le héros le plus proche de son niveau suivant', () => {
    const s = game();
    const [a, b] = s.party;
    if (!a || !b) throw new Error('équipe');
    b.xp = xpForLevel(1) - 4;
    expect(nextReward(s.party, 0)).toBe(`Prochain palier : ${b.name} atteint le niveau 2 dans 4 XP.`);
    expect(a.xp).toBe(0);
  });
  it('au niveau maximum, la mèche suivante', () => {
    const s = game();
    for (const h of s.party) h.level = 50;
    expect(nextReward(s.party, 1)).toContain('mèche 2 sur 4');
  });
  it('la victoire porte un titre, une phrase et la récompense à venir', () => {
    const { s, b } = battle();
    const r = resultLines(outcome(), b, { party: s.party, wicks: 0, dark: false, battleNo: 2 });
    expect(WIN_TITLES).toContain(r.title);
    expect(r.lead).toMatch(/ennemis vaincus/);
    expect(r.next).toMatch(/^Prochain palier/);
  });
});
