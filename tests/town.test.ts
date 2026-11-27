import { describe, expect, it } from 'vitest';
import { castField, useField } from '../src/core/field';
import { derive } from '../src/core/heroes';
import { plainItem } from '../src/core/items';
import { lanternCap } from '../src/core/state';
import { arriveInTown, buyConsumable, buyItem, equip, innCost, rest, revive, reviveCost, sellItem, unequip, upgradeItem, upgradeLantern, waypoints } from '../src/core/town';
import { enterFloor } from '../src/core/explore';
import { game } from './helpers';

describe('Morne', () => {
  it('arriver en ville remplit la lanterne et la boutique', () => {
    const s = game();
    s.lantern.lueur = 3;
    arriveInTown(s);
    expect(s.lantern.lueur).toBe(lanternCap(s));
    expect(s.shop.length).toBeGreaterThanOrEqual(10);
  });
  it('l’auberge soigne et coûte de l’or (ou fait crédit)', () => {
    const s = game();
    for (const h of s.party) h.hp = 1;
    const g = s.gold;
    expect(rest(s).ok).toBe(true);
    expect(s.gold).toBe(g - innCost(s));
    for (const h of s.party) expect(h.hp).toBe(derive(h).maxHp);
    s.gold = 0;
    expect(rest(s).ok).toBe(true);
  });
  it('acheter, vendre, équiper, retirer', () => {
    const s = game();
    s.gold = 100000;
    arriveInTown(s);
    const it = s.shop[0];
    if (!it) throw new Error('boutique vide');
    expect(buyItem(s, it.uid).ok).toBe(true);
    expect(s.bag.some((x) => x.uid === it.uid)).toBe(true);
    const gold = s.gold;
    expect(sellItem(s, it.uid).ok).toBe(true);
    expect(s.gold).toBeGreaterThan(gold);
    const sword = plainItem(999, 'epee', 5);
    s.bag.push(sword);
    expect(equip(s, 0, sword.uid).ok).toBe(true);
    expect(s.party[0]?.equip.arme?.uid).toBe(999);
    expect(unequip(s, 0, 'arme').ok).toBe(true);
    expect(s.party[0]?.equip.arme).toBeUndefined();
  });
  it('on ne peut pas équiper un objet interdit', () => {
    const s = game();
    const p = plainItem(500, 'plates', 1);
    s.bag.push(p);
    expect(equip(s, 3, p.uid).ok).toBe(false);
  });
  it('relever un héros tombé', () => {
    const s = game();
    const h = s.party[1];
    if (!h) throw new Error();
    h.hp = 0;
    s.gold = reviveCost(h.level);
    expect(revive(s, 1).ok).toBe(true);
    expect(h.hp).toBeGreaterThan(0);
    expect(s.gold).toBe(0);
  });
  it('affûter coûte de l’or', () => {
    const s = game();
    s.gold = 10000;
    const w = s.party[0]?.equip.arme;
    if (!w) throw new Error();
    expect(upgradeItem(s, w.uid).ok).toBe(true);
    expect(w.plus).toBe(1);
  });
  it('améliorer la lanterne demande des éclats', () => {
    const s = game();
    s.gold = 10000;
    expect(upgradeLantern(s, 'cap').ok).toBe(false);
    s.shards = 5;
    expect(upgradeLantern(s, 'cap').ok).toBe(true);
    expect(lanternCap(s)).toBe(200);
  });
  it('consommables : achat refusé sans or', () => {
    const s = game();
    s.gold = 0;
    expect(buyConsumable(s, 'soin').ok).toBe(false);
  });
  it('le monte-charge propose les autels activés', () => {
    const s = game();
    expect(waypoints(s)).toHaveLength(1);
    s.floors['3'] = { seen: '', opened: [], chests: [], levers: [], fixed: [], pickups: [], notes: [], fountains: [], shrines: ['4,5'] };
    expect(waypoints(s).some((w) => w.floor === 3)).toBe(true);
    s.ended = true;
    expect(waypoints(s).some((w) => w.floor > 100)).toBe(true);
  });
});

describe('hors combat', () => {
  it('la fiole soigne, la pierre de retour ramène en ville', () => {
    const s = game();
    const h = s.party[0];
    if (!h) throw new Error();
    h.hp = 1;
    expect(useField(s, 'soin', 0).ok).toBe(true);
    expect(h.hp).toBeGreaterThan(1);
    expect(useField(s, 'retour').ok).toBe(false);
    enterFloor(s, 1);
    expect(useField(s, 'retour').ok).toBe(true);
    expect(s.location.kind).toBe('town');
  });
  it('le Lumen soigne hors combat avec sa Ferveur', () => {
    const s = game();
    const healer = s.party.findIndex((p) => p.cls === 'lumen');
    const t = s.party[0];
    if (!t) throw new Error();
    t.hp = 1;
    const mp = s.party[healer]?.mp ?? 0;
    expect(castField(s, healer, 'soin', 0).ok).toBe(true);
    expect(t.hp).toBeGreaterThan(1);
    expect(s.party[healer]?.mp).toBeLessThan(mp);
  });
});
