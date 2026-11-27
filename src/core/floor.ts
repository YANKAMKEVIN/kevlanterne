import { ABYSS_BASE, FLOORS, type FloorDef, type FloorObject } from '../data/floors';
import { generateAbyss } from './abyss';
import type { FloorProgress, GameState } from './types';
import { cellKey } from './types';

export interface Floor {
  def: FloorDef;
  id: number;
  w: number;
  h: number;
  tiles: string[];
  objects: Map<string, { letter: string; obj: FloorObject }>;
  up: { x: number; y: number };
  down: { x: number; y: number } | null;
  gates: Map<string, string[]>;
  abyss: boolean;
  zone: number;
}

const cache = new Map<string, Floor>();

export function buildFloor(def: FloorDef): Floor {
  const h = def.map.length;
  const w = def.map[0]?.length ?? 0;
  const objects = new Map<string, { letter: string; obj: FloorObject }>();
  const gates = new Map<string, string[]>();
  let up = { x: 1, y: 1 };
  let down: Floor['down'] = null;
  def.map.forEach((row, y) => {
    if (row.length !== w) throw new Error(`Étage ${def.id} : ligne ${y} de longueur ${row.length} au lieu de ${w}`);
    [...row].forEach((c, x) => {
      if (c === '<') up = { x, y };
      if (c === '>') down = { x, y };
      if (/[1-9]/.test(c)) gates.set(c, [...(gates.get(c) ?? []), cellKey(x, y)]);
      if (/[a-z]/.test(c)) {
        const obj = def.objects[c];
        if (!obj) throw new Error(`Étage ${def.id} : objet « ${c} » non défini`);
        objects.set(cellKey(x, y), { letter: c, obj });
      }
    });
  });
  return { def, id: def.id, w, h, tiles: def.map, objects, up, down, gates, abyss: def.id > ABYSS_BASE, zone: def.zone };
}

/** Étage par identifiant (1-12 : donjon dessiné ; 101+ : Abîme généré). */
export function getFloor(id: number, seed = 0): Floor {
  const key = id > ABYSS_BASE ? `${id}:${seed}` : String(id);
  let f = cache.get(key);
  if (!f) {
    const def = id > ABYSS_BASE ? generateAbyss(id - ABYSS_BASE, seed) : FLOORS[id - 1];
    if (!def) throw new Error(`Étage inconnu : ${id}`);
    f = buildFloor(def);
    cache.set(key, f);
  }
  return f;
}

export function tile(f: Floor, x: number, y: number): string {
  if (x < 0 || y < 0 || x >= f.w || y >= f.h) return '#';
  return f.tiles[y]?.[x] ?? '#';
}

export function emptyProgress(f: Floor): FloorProgress {
  return { seen: '0'.repeat(f.w * f.h), opened: [], chests: [], levers: [], fixed: [], pickups: [], notes: [], fountains: [], shrines: [] };
}

export function progressOf(s: GameState, f: Floor): FloorProgress {
  const k = String(f.id);
  let p = s.floors[k];
  if (!p || p.seen.length !== f.w * f.h) {
    p = { ...emptyProgress(f), ...(p ?? {}), seen: '0'.repeat(f.w * f.h) };
    s.floors[k] = p;
  }
  return p;
}

export function gateOpen(f: Floor, p: FloorProgress, digit: string): boolean {
  for (const [k, o] of f.objects) if (o.obj.kind === 'lever' && o.obj.gate === digit && p.levers.includes(k)) return true;
  return false;
}

export type Block = null | 'wall' | 'water' | 'gate' | 'lock' | 'secret';

/** Peut-on entrer dans cette case ? (Les combats fixes se déclenchent en entrant.) */
export function blockAt(s: GameState, f: Floor, x: number, y: number): Block {
  const c = tile(f, x, y);
  const p = progressOf(s, f);
  const k = cellKey(x, y);
  if (c === '#') return 'wall';
  if (c === '~') return 'water';
  if (c === 'S') return p.opened.includes(k) ? null : 'secret';
  if (c === 'L') return p.opened.includes(k) ? null : 'lock';
  if (/[1-9]/.test(c)) return gateOpen(f, p, c) ? null : 'gate';
  return null;
}

/** Clé de la serrure d’un étage. */
export const floorKey = (f: Floor): string => `f${f.id}`;

export function markSeen(p: FloorProgress, f: Floor, x: number, y: number, radius: number): void {
  const arr = p.seen.split('');
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= f.w || ny >= f.h) continue;
      arr[ny * f.w + nx] = '1';
    }
  p.seen = arr.join('');
}

export const isSeen = (p: FloorProgress, f: Floor, x: number, y: number): boolean => p.seen[y * f.w + x] === '1';
