import { describe, expect, it } from 'vitest';
import { FLOORS } from '../src/data/floors';
import { monster } from '../src/data/monsters';
import { generateAbyss, abyssLevel } from '../src/core/abyss';
import { buildFloor, type Floor } from '../src/core/floor';
import { cellKey } from '../src/core/types';

/**
 * Accessibilité progressive : on explore, on ramasse clés et leviers,
 * on ouvre ce qu’ils débloquent, jusqu’à stabilité. Les murs secrets se fouillent.
 */
function solve(f: Floor): Set<string> {
  const keys = new Set<string>();
  const levers = new Set<string>();
  let seen = new Set<string>();
  for (let pass = 0; pass < 20; pass++) {
    const next = new Set<string>([cellKey(f.up.x, f.up.y)]);
    const q = [f.up];
    while (q.length) {
      const p = q.shift() as { x: number; y: number };
      const o = f.objects.get(cellKey(p.x, p.y))?.obj;
      if (o?.kind === 'key') keys.add(o.key);
      if (o?.kind === 'lever') levers.add(o.gate);
      const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: p.x + (dx ?? 0), y: p.y + (dy ?? 0) }));
      if (o?.kind === 'teleport') steps.push({ x: o.to[0], y: o.to[1] });
      for (const n of steps) {
        const k = cellKey(n.x, n.y);
        if (next.has(k)) continue;
        const c = f.tiles[n.y]?.[n.x] ?? '#';
        if (c === '#' || c === '~') continue;
        if (c === 'L' && !keys.has(`f${f.id}`)) continue;
        if (/[1-9]/.test(c) && !levers.has(c)) continue;
        next.add(k);
        q.push(n);
      }
    }
    if (next.size === seen.size) break;
    seen = next;
  }
  return seen;
}

describe('étages dessinés', () => {
  it('douze étages, identifiants consécutifs', () => {
    expect(FLOORS.map((f) => f.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  for (const def of FLOORS) {
    describe(`étage ${def.id} — ${def.name}`, () => {
      const f = buildFloor(def);
      it('carte rectangulaire et bordée de murs', () => {
        for (const row of def.map) expect(row.length).toBe(f.w);
        expect(def.map[0]).toMatch(/^#+$/);
        expect(def.map[f.h - 1]).toMatch(/^#+$/);
        for (const row of def.map) {
          expect(row[0]).toBe('#');
          expect(row[f.w - 1]).toBe('#');
        }
      });
      it('a une montée, et une descente sauf le dernier', () => {
        expect(def.map.join('').split('<').length - 1).toBe(1);
        if (def.id < 12) expect(f.down).not.toBeNull();
      });
      it('chaque serrure a sa clé, chaque herse son levier', () => {
        const flat = def.map.join('');
        if (flat.includes('L')) expect([...f.objects.values()].some((o) => o.obj.kind === 'key' && o.obj.key === `f${def.id}`)).toBe(true);
        for (const d of new Set(flat.match(/[1-9]/g) ?? [])) expect([...f.objects.values()].some((o) => o.obj.kind === 'lever' && o.obj.gate === d)).toBe(true);
      });
      it('les rencontres utilisent des monstres existants', () => {
        for (const [group] of def.encounters) for (const id of group) expect(() => monster(id)).not.toThrow();
        for (const o of f.objects.values()) if (o.obj.kind === 'fixed') for (const id of o.obj.foes) expect(() => monster(id)).not.toThrow();
      });
      it('tout est atteignable : descente, coffres, combats, notes', () => {
        const reach = solve(f);
        if (f.down) expect(reach.has(cellKey(f.down.x, f.down.y))).toBe(true);
        for (const [k, o] of f.objects) if (o.obj.kind !== 'lock') expect(reach.has(k), `${o.obj.kind} en ${k}`).toBe(true);
        def.map.forEach((row, y) => [...row].forEach((c, x) => (c === 'C' || c === 'A') && expect(reach.has(cellKey(x, y))).toBe(true)));
      });
      it('les téléporteurs mènent sur du sol', () => {
        for (const o of f.objects.values()) if (o.obj.kind === 'teleport') expect('#~'.includes(def.map[o.obj.to[1]]?.[o.obj.to[0]] ?? '#')).toBe(false);
      });
    });
  }
  it('le dernier étage abrite le gardien final et la quatrième mèche', () => {
    const f = buildFloor(FLOORS[11] as (typeof FLOORS)[number]);
    expect([...f.objects.values()].some((o) => o.obj.kind === 'fixed' && o.obj.boss && o.obj.wick === 4)).toBe(true);
  });
  it('les quatre mèches sont toutes placées', () => {
    const wicks = FLOORS.flatMap((d) => Object.values(d.objects)).filter((o) => o.kind === 'fixed' && o.wick).map((o) => (o.kind === 'fixed' ? o.wick : 0));
    expect(wicks.sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('Abîme', () => {
  for (let depth = 1; depth <= 30; depth += 3)
    it(`profondeur ${depth} générée et praticable`, () => {
      const def = generateAbyss(depth, 1234);
      const f = buildFloor(def);
      expect(f.down).not.toBeNull();
      const reach = solve(f);
      if (f.down) expect(reach.has(cellKey(f.down.x, f.down.y))).toBe(true);
    });
  it('déterministe pour une graine', () => {
    expect(generateAbyss(4, 9).map).toEqual(generateAbyss(4, 9).map);
    expect(generateAbyss(4, 9).map).not.toEqual(generateAbyss(4, 10).map);
  });
  it('le niveau des monstres monte puis plafonne', () => {
    expect(abyssLevel(10)).toBeGreaterThan(abyssLevel(1));
    expect(abyssLevel(500)).toBe(50);
  });
});
