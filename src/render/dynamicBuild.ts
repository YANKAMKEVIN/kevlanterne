import * as THREE from 'three';
import { blockAt, gateOpen, progressOf, tile, type Floor } from '../core/floor';
import type { GameState } from '../core/types';
import { cellKey } from '../core/types';
import { monster } from '../data/monsters';
import type { Emitter } from './lighting';
import { merchantCanvas } from './merchantArt';
import { monsterCanvas } from './monsterArt';
import { chestMesh, doorMesh, fountainMesh, gateMesh, glowSprite, H, keyMesh, leverMesh, padMesh, runeMesh, shrineMesh, stairsMesh, steleMesh, trapMesh } from './props';
import { sharedDoorTexture, spriteOf, type ZoneMaterials } from './surfaces';
import type { ZoneStyle } from './textures';

/** Les quatre voisins orthogonaux et l’orientation (yaw) qui leur fait face. */
const FACING: readonly (readonly [number, number, number])[] = [
  [0, 1, 0],
  [1, 0, -Math.PI / 2],
  [0, -1, Math.PI],
  [-1, 0, Math.PI / 2],
];

/** Orientation d’un objet adossé : il « regarde » la première case ouverte voisine. */
export function facingRot(s: GameState, f: Floor, x: number, y: number): number {
  for (const [dx, dy, r] of FACING) if (!blockAt(s, f, x + dx, y + dy)) return r;
  return 0;
}

export interface DynamicBuild {
  emitters: Emitter[];
  doors: Map<string, THREE.Group>;
}

/**
 * Objets qui changent avec la progression : portes, herses, coffres, autels,
 * fontaines, leviers, clés, marchands et monstres fixes.
 */
export function buildDynamic(group: THREE.Group, s: GameState, f: Floor, mats: ZoneMaterials, style: ZoneStyle): DynamicBuild {
  const p = progressOf(s, f);
  const emitters: Emitter[] = [];
  const doors = new Map<string, THREE.Group>();
  const scout = s.party.some((h) => h.cls === 'rodeuse' && h.hp > 0);
  const add = (o: THREE.Object3D, x: number, y: number, rot = 0) => {
    o.position.x += x;
    o.position.z += y;
    o.rotation.y = rot;
    group.add(o);
  };
  const light = (x: number, y: number, z: number, color: string, power: number) => emitters.push({ x, y, z, color, power });
  const axisRot = (x: number, y: number) => (blockAt(s, f, x - 1, y) === 'wall' && blockAt(s, f, x + 1, y) === 'wall' ? 0 : Math.PI / 2);
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      const c = tile(f, x, y);
      const k = cellKey(x, y);
      if (c === '+' || c === 'L') {
        const locked = c === 'L' && !p.opened.includes(k);
        const d = doorMesh(sharedDoorTexture(), locked);
        d.userData.locked = locked;
        d.userData.cx = x;
        d.userData.cy = y;
        add(d, x, y, axisRot(x, y));
        doors.set(k, d);
      } else if (/[1-9]/.test(c)) {
        const g = gateMesh();
        if (gateOpen(f, p, c)) g.position.y = H * 0.92;
        add(g, x, y, axisRot(x, y));
      } else if (c === 'C') add(chestMesh(p.chests.includes(k), false), x, y, 0);
      else if (c === 'A') {
        add(shrineMesh(style.glow), x, y);
        light(x, 0.8, y, '#ffcf6b', 2.2);
      } else if (c === 'F') {
        const active = !p.fountains.includes(k);
        add(fountainMesh(active), x, y);
        if (active) light(x, 0.5, y, '#7fe6ff', 1.2);
      } else if (c === '<' || c === '>') add(stairsMesh(c === '>', mats.wall), x, y, facingRot(s, f, x, y));
      else if (c === 'T' && (p.opened.includes(k) || scout)) add(trapMesh(), x, y);
      else if (c === 'R') add(runeMesh(style.glow), x, y);
      const o = f.objects.get(k);
      if (!o) continue;
      const obj = o.obj;
      if (obj.kind === 'chest') add(chestMesh(p.chests.includes(k), true), x, y);
      else if (obj.kind === 'lever') add(leverMesh(p.levers.includes(k)), x, y, facingRot(s, f, x, y));
      else if (obj.kind === 'teleport') add(padMesh(style.glow), x, y);
      else if (obj.kind === 'note') add(steleMesh(style.glow), x, y, facingRot(s, f, x, y));
      else if (obj.kind === 'key' && !p.pickups.includes(k)) add(keyMesh(), x, y);
      else if (obj.kind === 'merchant') {
        const sp = spriteOf(merchantCanvas(), 0.9);
        sp.position.set(0, 0.45, 0);
        const lamp = glowSprite('#ffb347', 0.8, 0.6);
        lamp.position.set(0.2, 0.4, 0.05);
        const g = new THREE.Group();
        g.add(sp, lamp);
        add(g, x, y);
        light(x, 0.6, y, '#ffb347', 1.6);
      } else if (obj.kind === 'fixed' && !p.fixed.includes(obj.id)) {
        const lead = obj.foes[0] ?? 'rat';
        const m = monster(lead);
        const sp = spriteOf(monsterCanvas(lead), 0.85 * m.size);
        sp.position.y = 0.42 * m.size;
        sp.material.color.set('#9a8f88');
        const g = new THREE.Group();
        g.add(sp);
        g.userData.idle = sp;
        add(g, x, y);
      }
    }
  return { emitters, doors };
}
