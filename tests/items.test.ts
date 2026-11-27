import { describe, expect, it } from 'vitest';
import { BASES, UNIQUES } from '../src/data/items';
import { createHero, derive } from '../src/core/heroes';
import { canEquip, describeBonuses, itemBonuses, itemValue, makeUnique, plainItem, rollItem, sellValue, upgradeCost } from '../src/core/items';
import { Rng } from '../src/core/rng';

describe('objets', () => {
  it('rollItem produit des objets valides à tous les paliers', () => {
    const r = new Rng(4);
    for (let t = 1; t <= 8; t++)
      for (let i = 0; i < 50; i++) {
        const it = rollItem(r, i, t);
        expect(it.tier).toBe(t);
        expect(it.name.length).toBeGreaterThan(3);
        expect(it.affixes.length).toBeLessThanOrEqual(4);
        expect(new Set(it.affixes.map((a) => a.k)).size).toBe(it.affixes.length);
      }
  });
  it('la rareté forcée est respectée', () => {
    const it = rollItem(new Rng(1), 1, 3, { rarity: 3 });
    expect(it.rarity).toBe(3);
    expect(it.affixes.length).toBeGreaterThan(0);
  });
  it('les uniques existent et sont légendaires', () => {
    for (const u of UNIQUES) {
      const it = makeUnique(1, u.id);
      expect(it.rarity).toBe(4);
      expect(BASES.some((b) => b.id === it.base)).toBe(true);
    }
  });
  it('le palier augmente les bonus', () => {
    const a = itemBonuses(plainItem(1, 'epee', 1)).atk ?? 0;
    const b = itemBonuses(plainItem(1, 'epee', 6)).atk ?? 0;
    expect(b).toBeGreaterThan(a);
  });
  it('l’affûtage renforce l’objet et coûte de plus en plus', () => {
    const it = plainItem(1, 'epee', 3);
    const a = itemBonuses(it).atk ?? 0;
    const c0 = upgradeCost(it);
    it.plus = 3;
    expect(itemBonuses(it).atk ?? 0).toBeGreaterThan(a);
    expect(upgradeCost(it)).toBeGreaterThan(c0);
  });
  it('la revente vaut un quart', () => {
    const it = plainItem(1, 'plates', 4);
    expect(sellValue(it)).toBe(Math.round(itemValue(it) / 4));
  });
  it('restrictions de classe', () => {
    expect(canEquip(createHero(0, 'a', 'arcaniste'), plainItem(1, 'plates', 1))).toBe(false);
    expect(canEquip(createHero(0, 'a', 'gardien'), plainItem(1, 'plates', 1))).toBe(true);
    expect(canEquip(createHero(0, 'a', 'lame'), plainItem(1, 'baton', 1))).toBe(false);
  });
  it('l’équipement modifie les statistiques', () => {
    const h = createHero(0, 'a', 'lame');
    const before = derive(h).atk;
    h.equip.arme = plainItem(9, 'epee', 8);
    expect(derive(h).atk).toBeGreaterThan(before);
  });
  it('les bonus affichés sont des entiers', () => {
    const r = new Rng(77);
    for (let i = 0; i < 100; i++) for (const line of describeBonuses(rollItem(r, i, 1 + (i % 8)))) expect(line).not.toMatch(/\d\.\d/);
  });
});
