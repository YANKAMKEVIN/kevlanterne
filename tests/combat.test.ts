import { describe, expect, it } from 'vitest';
import { MONSTERS } from '../src/data/monsters';
import { skill } from '../src/data/skills';
import { battleRewards, byKey, createBattle, resolveRound, type Command } from '../src/core/combat';
import { foeFighter, living } from '../src/core/fighter';
import { heroAuto } from '../src/core/tactics';
import { ctx, game } from './helpers';

const autoAll = (b: ReturnType<typeof createBattle>, items: Record<string, number>): Command[] =>
  living(b.fighters, 'hero').map((f) => heroAuto(b, f, { items: items as never, lueur: 100, important: false }));

describe('combat', () => {
  it('tous les monstres sont bien définis', () => {
    for (const m of Object.values(MONSTERS)) {
      expect(m.skills.length).toBeGreaterThan(0);
      for (const [id] of m.skills) expect(() => skill(id)).not.toThrow();
      const f = foeFighter(m.id, 0, 'normal');
      expect(f.hp).toBeGreaterThan(0);
    }
  });
  it('une équipe de départ bat des rats', () => {
    const s = game(3);
    const b = createBattle(s.party, [{ id: 'rat' }, { id: 'rat' }], 'normal');
    const c = ctx(3);
    for (let i = 0; i < 30 && !b.result; i++) resolveRound(c, b, autoAll(b, s.consumables));
    expect(b.result).toBe('win');
    expect(battleRewards(b).xp).toBeGreaterThan(0);
  });
  it('une équipe de niveau 1 perd contre le gardien final', () => {
    const s = game(3);
    const b = createBattle(s.party, [{ id: 'devoreur' }], 'normal');
    const c = ctx(3);
    for (let i = 0; i < 60 && !b.result; i++) resolveRound(c, b, autoAll(b, s.consumables));
    expect(b.result).toBe('lose');
  });
  it('on ne fuit pas un gardien', () => {
    const s = game(3);
    const b = createBattle(s.party, [{ id: 'devoreur' }], 'normal');
    expect(b.canFlee).toBe(false);
    const ev = resolveRound(ctx(1), b, [], true);
    expect(b.result).not.toBe('fled');
    expect(ev.some((e) => e.t === 'flee' && e.ok)).toBe(false);
  });
  it('la fuite peut réussir face à des monstres ordinaires', () => {
    let fled = 0;
    for (let seed = 1; seed < 30; seed++) {
      const s = game(seed);
      const b = createBattle(s.party, [{ id: 'rat' }], 'normal');
      resolveRound(ctx(seed), b, [], true);
      if (b.result === 'fled') fled++;
    }
    expect(fled).toBeGreaterThan(5);
  });
  it('les PV ne deviennent jamais négatifs et les KO sont signalés', () => {
    const s = game(8);
    const b = createBattle(s.party, [{ id: 'cristallin' }, { id: 'mineur' }, { id: 'crabe' }], 'normal');
    const c = ctx(8);
    for (let i = 0; i < 40 && !b.result; i++) {
      const ev = resolveRound(c, b, autoAll(b, s.consumables));
      for (const f of b.fighters) expect(f.hp).toBeGreaterThanOrEqual(0);
      for (const e of ev) if (e.t === 'ko') expect(byKey(b, e.target)?.hp).toBe(0);
    }
    expect(b.result).not.toBeNull();
  });
  it('la défense rend de la Ferveur', () => {
    const s = game(2);
    const b = createBattle(s.party, [{ id: 'rat' }], 'normal');
    const h = byKey(b, 'h0');
    if (!h) throw new Error('héros');
    h.mp = 0;
    resolveRound(ctx(2), b, [{ actor: 'h0', kind: 'defend' }]);
    expect(h.mp).toBeGreaterThan(0);
  });
  it('la difficulté change la robustesse des monstres', () => {
    expect(foeFighter('rat', 0, 'cruel').maxHp).toBeGreaterThan(foeFighter('rat', 0, 'conte').maxHp);
  });
  it('l’embuscade ennemie prive l’équipe du premier tour', () => {
    const s = game(4);
    const b = createBattle(s.party, [{ id: 'rat' }], 'normal', { ambush: 'foes' });
    const ev = resolveRound(ctx(4), b, autoAll(b, s.consumables));
    expect(ev.filter((e) => e.t === 'act' && e.actor.startsWith('h')).length).toBe(0);
  });
});
