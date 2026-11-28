import { describe, expect, it } from 'vitest';
import { createBattle, perform, type Battle, type BattleEvent } from '../src/core/combat';
import { hasStatus, type Fighter } from '../src/core/fighter';
import { gainXp, knownSkills, xpForLevel } from '../src/core/heroes';
import { CLASSES } from '../src/data/classes';
import { skill } from '../src/data/skills';
import type { ClassId } from '../src/core/types';
import { ctx, game } from './helpers';

const CLASS_IDS = Object.keys(CLASSES) as ClassId[];

/** Équipe de quatre héros de la classe donnée, montés au niveau 50. */
function veterans(cls: ClassId): Battle {
  const s = game(9, [cls, cls, cls, cls]);
  for (const h of s.party) {
    gainXp(h, xpForLevel(50) * 2);
    h.hp = 9999;
    h.mp = 9999;
  }
  const b = createBattle(s.party, [{ id: 'mineur' }, { id: 'crabe' }, { id: 'rat' }], 'normal');
  for (const f of b.fighters) if (f.side === 'hero') {
    f.hp = f.maxHp;
    f.mp = f.maxMp;
  }
  return b;
}

const targetFor = (b: Battle, kind: string, target: string): string | undefined => {
  if (target === 'enemy') return b.fighters.find((f) => f.side === 'foe' && f.hp > 0 && f.row === 'front')?.key ?? 'f0';
  if (target === 'ally') return 'h1';
  if (target === 'koAlly') return 'h3';
  void kind;
  return undefined;
};

describe('compétences des héros', () => {
  for (const cls of CLASS_IDS)
    describe(CLASSES[cls].name, () => {
      it('apprend toutes ses compétences au niveau 50', () => {
        const b = veterans(cls);
        const hero = b.fighters[0] as Fighter;
        const learned = hero.skills.map(([id]) => id);
        for (const [lvl, id] of CLASSES[cls].skills) if (lvl <= 50) expect(learned).toContain(id);
      });
      for (const [, id] of CLASSES[cls].skills) {
        const def = skill(id);
        it(`${def.name} (${def.kind}, ${def.target}) : effet cohérent et coût payé`, () => {
          const b = veterans(cls);
          const caster = b.fighters.find((f) => f.key === 'h0') as Fighter;
          caster.row = 'front';
          if (def.target === 'koAlly') (b.fighters.find((f) => f.key === 'h3') as Fighter).hp = 0;
          if (def.kind === 'heal') for (const f of b.fighters) if (f.side === 'hero' && f.hp > 0) f.hp = Math.round(f.maxHp * 0.3);
          const foesHp = b.fighters.filter((f) => f.side === 'foe').reduce((a, f) => a + f.hp, 0);
          const heroHp = b.fighters.filter((f) => f.side === 'hero').reduce((a, f) => a + f.hp, 0);
          const mp0 = caster.mp;
          const ev: BattleEvent[] = [];
          let paidLueur = 0;
          perform({ ...ctx(4), spendLueur: (n) => ((paidLueur += n), true) }, b, caster, def, targetFor(b, def.kind, def.target), ev);
          expect(ev[0]).toMatchObject({ t: 'act', actor: 'h0' });
          expect(caster.mp).toBeLessThanOrEqual(mp0);
          if (def.cost > 0) expect(caster.mp).toBe(mp0 - def.cost);
          if (def.lueur) expect(paidLueur).toBe(def.lueur);
          const foesAfter = b.fighters.filter((f) => f.side === 'foe').reduce((a, f) => a + f.hp, 0);
          const heroAfter = b.fighters.filter((f) => f.side === 'hero').reduce((a, f) => a + f.hp, 0);
          if (def.kind === 'phys' || def.kind === 'mag') {
            const missedAll = ev.filter((e) => e.t === 'dmg').length === 0;
            if (!missedAll) expect(foesAfter).toBeLessThan(foesHp);
          }
          if (def.kind === 'heal') expect(heroAfter).toBeGreaterThan(heroHp);
          if (def.kind === 'revive') expect((b.fighters.find((f) => f.key === 'h3') as Fighter).hp).toBeGreaterThan(0);
          if (def.kind === 'buff' && def.selfStatus) expect(hasStatus(caster, def.selfStatus.id)).toBeDefined();
          for (const f of b.fighters) {
            expect(f.hp).toBeGreaterThanOrEqual(0);
            expect(f.hp).toBeLessThanOrEqual(f.maxHp);
          }
        });
      }
    });
  it('les compétences connues dépendent du niveau', () => {
    const s = game(1, ['lumen']);
    const h = s.party[0];
    if (!h) throw new Error('héros');
    const before = knownSkills(h).length;
    gainXp(h, xpForLevel(30));
    expect(knownSkills(h).length).toBeGreaterThan(before);
  });
});
