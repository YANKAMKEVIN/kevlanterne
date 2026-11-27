import { describe, expect, it } from 'vitest';
import { CLASSES, CLASS_IDS, MAX_LEVEL } from '../src/data/classes';
import { skill } from '../src/data/skills';
import { createHero, derive, gainXp, knownSkills, xpForLevel } from '../src/core/heroes';

describe('héros', () => {
  it('chaque classe a des statistiques cohérentes au niveau 1', () => {
    for (const id of CLASS_IDS) {
      const d = derive(createHero(0, 'x', id));
      expect(d.maxHp).toBeGreaterThan(20);
      expect(d.maxMp).toBeGreaterThan(0);
      expect(d.atk).toBeGreaterThan(0);
    }
  });
  it('toutes les compétences de classe existent', () => {
    for (const id of CLASS_IDS) for (const [, sk] of CLASSES[id].skills) expect(() => skill(sk)).not.toThrow();
  });
  it('la courbe d’expérience est croissante', () => {
    for (let l = 1; l < MAX_LEVEL; l++) expect(xpForLevel(l + 1)).toBeGreaterThan(xpForLevel(l));
  });
  it('gagner de l’XP fait monter de niveau et apprend des compétences', () => {
    const h = createHero(0, 'x', 'lumen');
    const before = knownSkills(h).length;
    const ups = gainXp(h, 50000);
    expect(ups.length).toBeGreaterThan(5);
    expect(h.level).toBeGreaterThan(6);
    expect(knownSkills(h).length).toBeGreaterThan(before);
    expect(ups.some((u) => u.learned.length > 0)).toBe(true);
  });
  it('le niveau est plafonné', () => {
    const h = createHero(0, 'x', 'lame');
    gainXp(h, 1e12);
    expect(h.level).toBe(MAX_LEVEL);
  });
  it('un héros tombé ne gagne pas d’expérience', () => {
    const h = createHero(0, 'x', 'lame');
    h.hp = 0;
    expect(gainXp(h, 1000)).toEqual([]);
    expect(h.xp).toBe(0);
  });
  it('les statistiques croissent avec le niveau', () => {
    const a = createHero(0, 'x', 'gardien');
    const b = createHero(0, 'x', 'gardien');
    b.level = 30;
    expect(derive(b).maxHp).toBeGreaterThan(derive(a).maxHp * 3);
  });
});
