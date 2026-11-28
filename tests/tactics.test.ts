import { describe, expect, it } from 'vitest';
import { createBattle, type Battle } from '../src/core/combat';
import { addStatus, living, type Fighter } from '../src/core/fighter';
import { Rng } from '../src/core/rng';
import { foeAction, heroAuto, reachable, type AutoOpts } from '../src/core/tactics';
import { MONSTERS } from '../src/data/monsters';
import { skill } from '../src/data/skills';
import { game } from './helpers';

const opts = (o: Partial<AutoOpts> = {}): AutoOpts => ({ items: { soin: 3, grandSoin: 1, ferveur: 1, sel: 1, braise: 2, bombe: 1 } as AutoOpts['items'], lueur: 100, important: false, ...o });
const get = (b: Battle, key: string): Fighter => {
  const f = b.fighters.find((x) => x.key === key);
  if (!f) throw new Error(key);
  return f;
};

describe('IA des monstres', () => {
  it('la mêlée ne vise pas le rang arrière tant que le rang avant tient', () => {
    const s = game(1);
    const b = createBattle(s.party, [{ id: 'rat' }], 'normal');
    const rat = get(b, 'f0');
    const reach = reachable(b, rat, skill('attaque'));
    expect(reach.length).toBeGreaterThan(0);
    expect(reach.every((f) => f.row === 'front')).toBe(true);
    // rang avant tombé : tout le monde devient atteignable
    for (const h of living(b.fighters, 'hero')) if (h.row === 'front') h.hp = 0;
    expect(reachable(b, rat, skill('attaque')).length).toBe(living(b.fighters, 'hero').length);
  });
  it('un tireur atteint tout le monde, rang arrière compris', () => {
    const s = game(1);
    const b = createBattle(s.party, [{ id: 'rat' }], 'normal');
    const caster = get(b, 'f0');
    caster.ranged = true;
    expect(reachable(b, caster, skill('attaque')).length).toBe(living(b.fighters, 'hero').length);
  });
  it('les monstres choisissent toujours une compétence connue et une cible vivante', () => {
    const rng = new Rng(9);
    const ids = ['rat', 'crabe', 'mineur', 'cristallin', 'noye', 'devoreur'];
    for (const id of ids) {
      const s = game(3);
      const b = createBattle(s.party, [{ id }, { id: 'rat' }], 'normal');
      const a = get(b, 'f0');
      for (let i = 0; i < 40; i++) {
        const act = foeAction(rng, b, a);
        expect(() => skill(act.skill)).not.toThrow();
        if (act.target) expect(b.fighters.find((f) => f.key === act.target)?.hp).toBeGreaterThan(0);
      }
    }
  });
  it('la provocation attire la majorité des coups ciblés', () => {
    const rng = new Rng(4);
    const s = game(4);
    const b = createBattle(s.party, [{ id: 'rat' }], 'normal');
    const tank = get(b, 'h1');
    addStatus(tank, 'provoc', 3);
    const rat = get(b, 'f0');
    let onTank = 0;
    let targeted = 0;
    for (let i = 0; i < 300; i++) {
      const act = foeAction(rng, b, rat);
      if (!act.target) continue;
      targeted++;
      if (act.target === tank.key) onTank++;
    }
    expect(targeted).toBeGreaterThan(50);
    expect(onTank / targeted).toBeGreaterThan(0.6);
  });
  it('un soigneur ennemi ne soigne que s’il y a un blessé, et le plus entamé', () => {
    const healers = Object.values(MONSTERS)
      .filter((m) => !m.boss && m.skills.some(([sid]) => skill(sid).kind === 'heal'))
      .map((m) => m.id);
    expect(healers.length).toBeGreaterThan(0);
    const rng = new Rng(2);
    for (const id of healers) {
      const s = game(2);
      const b = createBattle(s.party, [{ id }, { id: 'rat' }, { id: 'rat' }], 'normal');
      const me = get(b, 'f0');
      for (let i = 0; i < 60; i++) expect(skill(foeAction(rng, b, me).skill).kind).not.toBe('heal');
      const hurt = get(b, 'f2');
      hurt.hp = Math.round(hurt.maxHp * 0.2);
      let healed = 0;
      for (let i = 0; i < 200; i++) {
        const act = foeAction(rng, b, me);
        if (skill(act.skill).kind === 'heal') {
          healed++;
          expect(act.target).toBe(hurt.key);
        }
      }
      expect(healed).toBeGreaterThan(0);
    }
  });
});

describe('ordres automatiques des héros', () => {
  it('relève un allié tombé avec la compétence adaptée ou une braise', () => {
    const s = game(5);
    s.party.forEach((h) => (h.level = 30));
    const b = createBattle(s.party, [{ id: 'rat' }], 'normal');
    const dead = get(b, 'h0');
    dead.hp = 0;
    const cmds = living(b.fighters, 'hero').map((f) => heroAuto(b, f, opts()));
    expect(cmds.some((c) => (c.kind === 'skill' && c.skill === 'releve') || (c.kind === 'item' && c.item === 'braise'))).toBe(true);
    for (const c of cmds) if ((c.kind === 'skill' && c.skill === 'releve') || (c.kind === 'item' && c.item === 'braise')) expect(c.target).toBe(dead.key);
  });
  it('le soigneur soigne l’allié en danger', () => {
    const s = game(6);
    const b = createBattle(s.party, [{ id: 'rat' }], 'normal');
    const lumen = b.fighters.find((f) => f.side === 'hero' && f.skills.some(([id]) => id === 'soin'));
    if (!lumen) throw new Error('soigneur absent');
    lumen.mp = lumen.maxMp;
    const victim = get(b, 'h0');
    victim.hp = Math.round(victim.maxHp * 0.2);
    const c = heroAuto(b, lumen, opts());
    expect(c).toMatchObject({ kind: 'skill', skill: 'soin', target: victim.key });
  });
  it('sans Ferveur ni objet, un héros attaque toujours une cible valide', () => {
    const s = game(7);
    const b = createBattle(s.party, [{ id: 'rat' }, { id: 'crabe' }], 'normal');
    for (const f of living(b.fighters, 'hero')) {
      f.mp = 0;
      const c = heroAuto(b, f, opts({ items: { soin: 0, grandSoin: 0, ferveur: 0, sel: 0, braise: 0, bombe: 0 } as AutoOpts['items'] }));
      expect(c.kind).toBe('skill');
      if (c.kind === 'skill') {
        expect(skill(c.skill).cost).toBe(0);
        if (c.target) expect(get(b, c.target).side).toBe('foe');
      }
    }
  });
});
