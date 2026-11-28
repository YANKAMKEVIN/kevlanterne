import { describe, expect, it } from 'vitest';
import { applyDamage } from '../src/core/battleCore';
import { useItemInBattle } from '../src/core/battleItems';
import { createBattle, resolveRound, type Battle, type BattleEvent } from '../src/core/combat';
import { addStatus, hasStatus, type Fighter } from '../src/core/fighter';
import type { ConsumableId } from '../src/core/types';
import { ctx, game } from './helpers';

const battle = (foes = [{ id: 'rat' }, { id: 'crabe' }]): Battle => createBattle(game(3).party, foes, 'normal');
const get = (b: Battle, key: string): Fighter => {
  const f = b.fighters.find((x) => x.key === key);
  if (!f) throw new Error(key);
  return f;
};
const use = (b: Battle, id: ConsumableId, target?: string, have = true): BattleEvent[] => {
  const ev: BattleEvent[] = [];
  useItemInBattle({ ...ctx(5), useItem: () => have }, b, get(b, 'h0'), id, target, ev);
  return ev;
};

describe('consommables en combat', () => {
  it('fiole : rend 45 % des PV sans dépasser le maximum', () => {
    const b = battle();
    const t = get(b, 'h1');
    t.hp = 1;
    const ev = use(b, 'soin', 'h1');
    expect(t.hp).toBe(Math.min(t.maxHp, 1 + Math.round(t.maxHp * 0.45)));
    expect(ev).toContainEqual({ t: 'heal', target: 'h1', amount: t.hp - 1 });
    t.hp = t.maxHp - 1;
    use(b, 'soin', 'h1');
    expect(t.hp).toBe(t.maxHp);
  });
  it('grande fiole : PV au maximum', () => {
    const b = battle();
    const t = get(b, 'h2');
    t.hp = 3;
    use(b, 'grandSoin', 'h2');
    expect(t.hp).toBe(t.maxHp);
  });
  it('une fiole ne relève pas un héros tombé', () => {
    const b = battle();
    const t = get(b, 'h1');
    t.hp = 0;
    use(b, 'grandSoin', 'h1');
    expect(t.hp).toBe(0);
  });
  it('ferveur : rend la moitié de la Ferveur', () => {
    const b = battle();
    const t = get(b, 'h0');
    t.mp = 0;
    use(b, 'ferveur');
    expect(t.mp).toBe(Math.min(t.maxMp, Math.round(t.maxMp * 0.5)));
  });
  it('sel : purge les altérations négatives de toute l’équipe, garde les bonnes', () => {
    const b = battle();
    addStatus(get(b, 'h0'), 'poison', 3, 5);
    addStatus(get(b, 'h2'), 'aveugle', 2);
    addStatus(get(b, 'h2'), 'bouclier', 2, 30);
    const ev = use(b, 'sel');
    expect(hasStatus(get(b, 'h0'), 'poison')).toBeUndefined();
    expect(hasStatus(get(b, 'h2'), 'aveugle')).toBeUndefined();
    expect(hasStatus(get(b, 'h2'), 'bouclier')).toBeDefined();
    expect(ev.filter((e) => e.t === 'status' && !e.on).length).toBe(2);
  });
  it('braise : relève à 40 % des PV le héros visé', () => {
    const b = battle();
    const t = get(b, 'h3');
    t.hp = 0;
    const ev = use(b, 'braise', 'h3');
    expect(t.hp).toBe(Math.round(t.maxHp * 0.4));
    expect(ev.map((e) => e.t)).toEqual(['act', 'revive', 'heal']);
  });
  it('bombe : brûle tous les monstres', () => {
    const b = battle();
    const before = b.fighters.filter((f) => f.side === 'foe').map((f) => f.hp);
    const ev = use(b, 'bombe');
    const after = b.fighters.filter((f) => f.side === 'foe').map((f) => f.hp);
    after.forEach((hp, i) => expect(hp).toBeLessThan(before[i] as number));
    expect(ev.filter((e) => e.t === 'dmg' && e.elem === 'feu').length).toBe(2);
  });
  it('sans l’objet : un message et aucun effet', () => {
    const b = battle();
    const t = get(b, 'h1');
    t.hp = 1;
    const ev = use(b, 'soin', 'h1', false);
    expect(t.hp).toBe(1);
    expect(ev).toHaveLength(1);
    expect(ev[0]?.t).toBe('text');
  });
});

describe('application des dégâts', () => {
  it('le bouclier absorbe puis disparaît', () => {
    const b = battle();
    const t = get(b, 'h0');
    const hp = t.hp;
    addStatus(t, 'bouclier', 3, 10);
    const ev: BattleEvent[] = [];
    applyDamage(b, ev, t, 25, 'phys', false, false, false);
    expect(t.hp).toBe(Math.max(0, hp - 15));
    expect(hasStatus(t, 'bouclier')).toBeUndefined();
    expect(ev).toContainEqual(expect.objectContaining({ t: 'dmg', amount: 15, absorbed: 10 }));
  });
  it('un coup réveille un dormeur', () => {
    const b = battle();
    const t = get(b, 'f0');
    addStatus(t, 'sommeil', 3);
    applyDamage(b, [], t, 1, 'phys', false, false, false);
    expect(hasStatus(t, 'sommeil')).toBeUndefined();
  });
  it('au moins 1 point de dégât, jamais de PV négatifs, K.-O. purge les altérations', () => {
    const b = battle();
    const t = get(b, 'f0');
    const hp = t.hp;
    applyDamage(b, [], t, 0.1, 'phys', false, false, false);
    expect(t.hp).toBe(hp - 1);
    addStatus(t, 'poison', 3, 5);
    const ev: BattleEvent[] = [];
    applyDamage(b, ev, t, 1e6, 'phys', false, false, false);
    expect(t.hp).toBe(0);
    expect(t.statuses).toEqual([]);
    expect(ev.some((e) => e.t === 'ko')).toBe(true);
  });
  it('un gardien entre en rage sous la moitié de ses PV, une seule fois', () => {
    const b = createBattle(game(3).party, [{ id: 'devoreur' }], 'normal');
    const boss = get(b, 'f0');
    const ev: BattleEvent[] = [];
    applyDamage(b, ev, boss, boss.maxHp * 0.6, 'phys', false, false, false);
    applyDamage(b, ev, boss, 1, 'phys', false, false, false);
    expect(boss.enraged).toBe(true);
    expect(ev.filter((e) => e.t === 'text').length).toBe(1);
  });
});

describe('déroulé d’un tour', () => {
  it('un objet utilisé en combat passe par les ordres du tour', () => {
    const s = game(3);
    const b = createBattle(s.party, [{ id: 'rat' }], 'normal');
    const t = get(b, 'h1');
    t.hp = Math.round(t.maxHp * 0.5);
    const ev = resolveRound(ctx(3), b, [{ actor: 'h0', kind: 'item', item: 'grandSoin', target: 'h1' }]);
    expect(ev.some((e) => e.t === 'heal' && e.target === 'h1')).toBe(true);
  });
  it('un combat se termine toujours (victoire, défaite ou fuite) en un nombre borné de tours', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = game(seed);
      const b = createBattle(s.party, [{ id: 'crabe' }, { id: 'mineur' }], 'normal');
      for (let r = 0; r < 200 && !b.result; r++) resolveRound(ctx(seed), b, b.fighters.filter((f) => f.side === 'hero' && f.hp > 0).map((f) => ({ actor: f.key, kind: 'skill' as const, skill: 'attaque', target: 'f0' })));
      expect(b.result).not.toBeNull();
    }
  });
});
