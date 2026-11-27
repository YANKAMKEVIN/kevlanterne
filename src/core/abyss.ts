import type { FloorDef, FloorObject } from '../data/floors/types';
import { MONSTERS } from '../data/monsters';
import { UNIQUES } from '../data/items';
import { ABYSS_BASE } from '../data/floors';
import { hashSeed, Rng } from './rng';

const SIZE = 25;
const ABYSS_NAMES = ['Les Marches Sans Nom', 'La Gorge Froide', 'Les Salles d’Écho', 'Le Ventre de Pierre', 'Les Racines du Monde', 'La Nuit Lente', 'Le Puits des Puits'];

interface RoomR {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Niveau des monstres à une profondeur donnée de l’Abîme. */
export const abyssLevel = (depth: number): number => Math.min(50, 29 + Math.round(depth * 1.6));

/**
 * Génère un étage de l’Abîme (après la fin du jeu) : salles reliées par des
 * couloirs, toujours connexes, contenu dépendant de la profondeur.
 */
export function generateAbyss(depth: number, seed: number): FloorDef {
  const rng = new Rng(hashSeed(`abime:${seed}:${depth}`));
  const g: string[][] = Array.from({ length: SIZE }, () => Array<string>(SIZE).fill('#'));
  const rooms: RoomR[] = [];
  for (let tries = 0; tries < 200 && rooms.length < 9; tries++) {
    const w = rng.int(3, 6);
    const h = rng.int(3, 5);
    const x = rng.int(1, SIZE - w - 2);
    const y = rng.int(1, SIZE - h - 2);
    if (rooms.some((r) => x <= r.x + r.w + 1 && x + w + 1 >= r.x && y <= r.y + r.h + 1 && y + h + 1 >= r.y)) continue;
    rooms.push({ x, y, w, h });
  }
  rooms.sort((a, b) => a.x + a.y - (b.x + b.y));
  const carve = (x: number, y: number, c = '.') => {
    if (x > 0 && y > 0 && x < SIZE - 1 && y < SIZE - 1 && g[y]) g[y][x] = c;
  };
  for (const r of rooms) for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) carve(i, j);
  const center = (r: RoomR) => ({ x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) });
  for (let i = 1; i < rooms.length; i++) {
    const a = center(rooms[i - 1] as RoomR);
    const b = center(rooms[i] as RoomR);
    if (rng.chance(0.5)) {
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) carve(x, a.y);
      for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) carve(b.x, y);
    } else {
      for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) carve(a.x, y);
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) carve(x, b.y);
    }
  }
  const first = rooms[0] as RoomR;
  const last = rooms[rooms.length - 1] as RoomR;
  const put = (x: number, y: number, c: string) => {
    if (g[y]?.[x] === '.') g[y][x] = c;
  };
  put(first.x, first.y, '<');
  put(last.x + last.w - 1, last.y + last.h - 1, '>');
  const objects: Record<string, FloorObject> = {};
  const level = abyssLevel(depth);
  // contenu des salles intermédiaires
  rooms.slice(1, -1).forEach((r, i) => {
    const c = center(r);
    if (i === 0 && depth % 3 === 0) put(r.x, r.y, 'A');
    else if (i === 1) put(r.x + r.w - 1, r.y, 'F');
    else if (rng.chance(0.55)) put(r.x + rng.int(0, r.w - 1), r.y + rng.int(0, r.h - 1), 'C');
    if (rng.chance(0.25)) put(c.x, c.y, rng.pick(['T', 'R', 'D']));
  });
  // gardien de profondeur : un groupe d’élite et un trésor
  const guard = rooms[Math.max(1, rooms.length - 2)] as RoomR;
  const elites = Object.values(MONSTERS).filter((m) => m.elite).map((m) => m.id);
  const commons = Object.values(MONSTERS).filter((m) => !m.boss && !m.elite).map((m) => m.id);
  const gx = guard.x + guard.w - 1;
  const gy = guard.y;
  if (g[gy]?.[gx] === '.') {
    g[gy][gx] = 'e';
    objects.e = { kind: 'fixed', id: `abime${depth}`, foes: [rng.pick(elites), rng.pick(commons), rng.pick(commons)], text: 'Les gardiens de l’Abîme sortent de la roche.' };
  }
  if (g[guard.y + guard.h - 1]?.[guard.x] === '.') {
    g[guard.y + guard.h - 1][guard.x] = 'f';
    const unique = depth % 5 === 0 ? UNIQUES[(depth / 5 - 1) % UNIQUES.length]?.id : undefined;
    objects.f = { kind: 'chest', tier: 8, rarity: depth % 5 === 0 ? 4 : 3, gold: 300 + depth * 60, shards: 1 + Math.floor(depth / 4), ...(unique ? { unique } : {}) };
  }
  const groups: [string[], number][] = [];
  for (let i = 0; i < 6; i++) {
    const n = rng.int(2, 4);
    groups.push([Array.from({ length: n }, () => rng.pick(commons)), 1]);
  }
  return {
    id: ABYSS_BASE + depth,
    name: `Abîme ${depth} — ${ABYSS_NAMES[depth % ABYSS_NAMES.length]}`,
    zone: 5,
    level: [level, level],
    startDir: 2,
    map: g.map((r) => r.join('')),
    objects,
    encounters: groups,
    rate: 0.06,
    intro: 'L’Abîme descend sans fin. Plus bas, plus riche, plus cruel.',
    monsterLevel: level,
  };
}
