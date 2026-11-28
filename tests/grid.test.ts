import { describe, expect, it } from 'vitest';
import { descendTo, enterFloor, here, move, turn, type MoveDir } from '../src/core/explore';
import { blockAt, getFloor, progressOf, tile } from '../src/core/floor';
import { Rng } from '../src/core/rng';
import { ABYSS_BASE, FLOORS } from '../src/data/floors';
import { DIR_DX, DIR_DY, type Dir } from '../src/core/types';
import { game } from './helpers';

const MOVES: MoveDir[] = ['fwd', 'back', 'left', 'right'];

/** Décalage attendu d’un déplacement relatif à l’orientation. */
function delta(dir: Dir, m: MoveDir): [number, number] {
  const d = m === 'fwd' ? dir : m === 'back' ? (dir + 2) % 4 : m === 'left' ? (dir + 3) % 4 : (dir + 1) % 4;
  return [DIR_DX[d] ?? 0, DIR_DY[d] ?? 0];
}

describe('déplacement sur la grille', () => {
  it('avancer, reculer et les pas de côté suivent l’orientation (ou butent)', () => {
    const s = game(2);
    enterFloor(s, 1);
    s.stepsSinceFight = -1e6; // pas de rencontre pendant ce test
    const rng = new Rng(5);
    let moved = 0;
    for (let i = 0; i < 400 && s.location.kind === 'dungeon' && s.location.floor === 1; i++) {
      s.stepsSinceFight = -1e6;
      const { f, x, y, dir } = here(s);
      const m = rng.pick(MOVES);
      const [dx, dy] = delta(dir, m);
      if (tile(f, x + dx, y + dy) === '<') continue; // l’escalier du haut ramène à Morne
      const blocked = blockAt(s, f, x + dx, y + dy) !== null;
      const ev = move(s, m);
      if (s.location.kind !== 'dungeon' || s.location.floor !== 1) break;
      if (ev.some((e) => e.t === 'teleport' || e.t === 'spin' || e.t === 'floor')) continue;
      const after = here(s);
      if (blocked) {
        expect([after.x, after.y]).toEqual([x, y]);
        expect(ev.some((e) => e.t === 'bump')).toBe(true);
      } else if (ev.some((e) => e.t === 'step')) {
        expect([after.x, after.y]).toEqual([x + dx, y + dy]);
        moved++;
      }
    }
    expect(moved).toBeGreaterThan(20);
  });
  it('pivoter à gauche puis à droite ne change rien, demi-tour deux fois non plus', () => {
    const s = game();
    enterFloor(s, 2);
    const d0 = here(s).dir;
    turn(s, 'left');
    expect(here(s).dir).toBe((d0 + 3) % 4);
    turn(s, 'right');
    turn(s, 'back');
    turn(s, 'back');
    expect(here(s).dir).toBe(d0);
  });
  for (const def of FLOORS)
    it(`étage ${def.id} : 1 500 pas au hasard sans jamais traverser un mur ni l’eau`, () => {
      const s = game(def.id);
      enterFloor(s, def.id);
      const rng = new Rng(def.id * 7);
      let steps = 0;
      for (let i = 0; i < 1500; i++) {
        if (s.location.kind !== 'dungeon') break;
        s.stepsSinceFight = -1e6;
        if (rng.chance(0.25)) turn(s, rng.chance(0.5) ? 'left' : 'right');
        else {
          const m = rng.pick(MOVES);
          const cur = here(s);
          const [dx, dy] = delta(cur.dir, m);
          if (tile(cur.f, cur.x + dx, cur.y + dy) === '<') continue;
          if (move(s, m).some((e) => e.t === 'step')) steps++;
        }
        if (s.location.kind !== 'dungeon') break;
        const { f, x, y } = here(s);
        const c = tile(f, x, y);
        expect('#~'.includes(c), `case ${c} en ${x},${y} (étage ${f.id})`).toBe(false);
        expect(s.lantern.lueur).toBeGreaterThanOrEqual(0);
        const p = progressOf(s, f);
        expect(p.seen.length).toBe(f.w * f.h);
      }
      expect(steps).toBeGreaterThan(100);
    });
});

describe('descente depuis Morne', () => {
  it('l’entrée du Puits mène à l’escalier du premier étage', () => {
    const s = game();
    descendTo(s, { floor: 1, x: -1, y: -1 });
    const f = getFloor(1);
    expect(s.location).toMatchObject({ kind: 'dungeon', floor: 1, x: f.up.x, y: f.up.y });
  });
  it('un autel activé ramène à sa case exacte', () => {
    const s = game();
    const f = getFloor(4);
    descendTo(s, { floor: 4, x: f.up.x, y: f.up.y });
    expect(s.location).toMatchObject({ kind: 'dungeon', floor: 4, x: f.up.x, y: f.up.y });
  });
  it('l’Abîme : nouvelle graine à chaque plongée, au plus profond atteint', () => {
    const s = game(3);
    s.ended = true;
    s.abyssBest = 4;
    descendTo(s, { floor: ABYSS_BASE + 1, x: -1, y: -1 });
    const seed1 = s.abyssSeed;
    expect(s.location).toMatchObject({ kind: 'dungeon', floor: ABYSS_BASE + 4 });
    descendTo(s, { floor: ABYSS_BASE + 1, x: -1, y: -1 });
    expect(s.abyssSeed).not.toBe(seed1);
    const { f, x, y } = here(s);
    expect('#~'.includes(tile(f, x, y))).toBe(false);
  });
});
