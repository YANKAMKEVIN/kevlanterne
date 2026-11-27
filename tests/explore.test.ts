import { describe, expect, it } from 'vitest';
import { enterFloor, examine, here, move, turn, useOil } from '../src/core/explore';
import { getFloor, progressOf, tile } from '../src/core/floor';
import { lanternCap } from '../src/core/state';
import { DIR_DX, DIR_DY, type Dir } from '../src/core/types';
import { game } from './helpers';

/** Oriente l’équipe vers une case libre voisine. */
function faceOpen(s: ReturnType<typeof game>): void {
  const { f, x, y } = here(s);
  for (let d = 0; d < 4; d++) {
    const c = tile(f, x + (DIR_DX[d] ?? 0), y + (DIR_DY[d] ?? 0));
    if ('.,'.includes(c) && s.location.kind === 'dungeon') {
      s.location.dir = d as Dir;
      return;
    }
  }
}

describe('exploration', () => {
  it('entrer dans un étage place l’équipe sur l’escalier', () => {
    const s = game();
    enterFloor(s, 1);
    const f = getFloor(1);
    expect(s.location).toMatchObject({ kind: 'dungeon', floor: 1, x: f.up.x, y: f.up.y });
    expect(s.maxFloor).toBe(1);
  });
  it('pivoter quatre fois revient à l’orientation de départ', () => {
    const s = game();
    enterFloor(s, 1);
    const d0 = here(s).dir;
    for (let i = 0; i < 4; i++) turn(s, 'right');
    expect(here(s).dir).toBe(d0);
    turn(s, 'back');
    expect(here(s).dir).toBe((d0 + 2) % 4);
  });
  it('un mur bloque et ne coûte pas de lueur', () => {
    const s = game();
    enterFloor(s, 1);
    const { f, x, y } = here(s);
    for (let d = 0; d < 4; d++) if (tile(f, x + (DIR_DX[d] ?? 0), y + (DIR_DY[d] ?? 0)) === '#' && s.location.kind === 'dungeon') s.location.dir = d as Dir;
    const l = s.lantern.lueur;
    const ev = move(s, 'fwd');
    expect(ev.some((e) => e.t === 'bump')).toBe(true);
    expect(s.lantern.lueur).toBe(l);
  });
  it('avancer consomme de la lueur et révèle la carte', () => {
    const s = game();
    enterFloor(s, 1);
    faceOpen(s);
    const f = getFloor(1);
    const seen0 = (progressOf(s, f).seen.match(/1/g) ?? []).length;
    const l = s.lantern.lueur;
    const ev = move(s, 'fwd');
    expect(ev.some((e) => e.t === 'step')).toBe(true);
    expect(s.lantern.lueur).toBeLessThan(l);
    expect((progressOf(s, f).seen.match(/1/g) ?? []).length).toBeGreaterThan(seen0);
    expect(s.stats.steps).toBe(1);
  });
  it('l’huile ravive la lanterne sans dépasser sa contenance', () => {
    const s = game();
    s.lantern.lueur = 10;
    expect(useOil(s)).toBe(true);
    expect(s.lantern.lueur).toBe(60);
    s.consumables.huile = 5;
    for (let i = 0; i < 5; i++) useOil(s);
    expect(s.lantern.lueur).toBeLessThanOrEqual(lanternCap(s));
    expect(useOil(s)).toBe(false);
  });
  it('remonter l’escalier du premier étage ramène à Morne', () => {
    const s = game();
    enterFloor(s, 1);
    const f = getFloor(1);
    // pas de côté puis retour sur l’escalier
    faceOpen(s);
    move(s, 'fwd');
    s.stepsSinceFight = -100;
    const ev = move(s, 'back');
    expect(ev.some((e) => e.t === 'town')).toBe(true);
    expect(s.location.kind).toBe('town');
    void f;
  });
  it('fouiller devant un mur secret l’ouvre', () => {
    const s = game();
    let found = false;
    for (let id = 1; id <= 12 && !found; id++) {
      const f = getFloor(id);
      f.tiles.forEach((row, y) =>
        [...row].forEach((c, x) => {
          if (found || c !== 'S') return;
          for (let d = 0; d < 4; d++) {
            const px = x - (DIR_DX[d] ?? 0);
            const py = y - (DIR_DY[d] ?? 0);
            if ('.,'.includes(tile(f, px, py))) {
              enterFloor(s, id, { x: px, y: py, dir: d as Dir });
              const ev = examine(s);
              expect(ev.some((e) => e.t === 'secret')).toBe(true);
              found = true;
              return;
            }
          }
        }),
      );
    }
    expect(found).toBe(true);
  });
  it('les rencontres aléatoires finissent par arriver', () => {
    const s = game(5);
    enterFloor(s, 2);
    let battles = 0;
    for (let i = 0; i < 400; i++) {
      faceOpen(s);
      const ev = move(s, 'fwd');
      if (ev.some((e) => e.t === 'battle')) {
        battles++;
        s.stepsSinceFight = 0;
      }
      if (s.location.kind !== 'dungeon') enterFloor(s, 2);
      if (ev.some((e) => e.t === 'floor')) enterFloor(s, 2);
    }
    expect(battles).toBeGreaterThan(3);
  });
});
