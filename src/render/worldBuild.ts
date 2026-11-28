import * as THREE from 'three';
import { blockAt, tile, type Floor } from '../core/floor';
import type { GameState } from '../core/types';
import { cellKey } from '../core/types';
import type { Emitter } from './lighting';
import { decorMesh, H } from './props';
import { stdMat } from './shared';
import type { ZoneMaterials } from './surfaces';
import type { ZoneStyle } from './textures';

/**
 * Géométrie fixe d’un étage : murs, sols, plafonds et liquides fusionnés en
 * un maillage par matériau (quelques appels de dessin seulement), plus le
 * décor de zone déterministe. Renvoie les sources lumineuses du décor.
 */
export function buildWorld(group: THREE.Group, s: GameState, f: Floor, mats: ZoneMaterials, style: ZoneStyle, maxDecor: number): Emitter[] {
  const walls: number[] = [];
  const wallUv: number[] = [];
  const floors: number[] = [];
  const floorUv: number[] = [];
  const ceils: number[] = [];
  const ceilUv: number[] = [];
  const liquid: number[] = [];
  const solid = (x: number, y: number) => {
    const c = tile(f, x, y);
    return c === '#' || (c === 'S' && blockAt(s, f, x, y) === 'secret');
  };
  const quad = (arr: number[], uv: number[], a: number[], b: number[], c: number[], d: number[]) => {
    arr.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      if (solid(x, y)) continue;
      const c = tile(f, x, y);
      const x0 = x - 0.5;
      const x1 = x + 0.5;
      const z0 = y - 0.5;
      const z1 = y + 0.5;
      if (c === '~') {
        liquid.push(x0, -0.12, z1, x1, -0.12, z1, x1, -0.12, z0, x0, -0.12, z1, x1, -0.12, z0, x0, -0.12, z0);
      } else if (c !== '>') quad(floors, floorUv, [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]);
      if (c !== '<') quad(ceils, ceilUv, [x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1]);
      // murs vers les cases pleines voisines
      if (solid(x, y - 1)) quad(walls, wallUv, [x0, 0, z0], [x1, 0, z0], [x1, H, z0], [x0, H, z0]);
      if (solid(x, y + 1)) quad(walls, wallUv, [x1, 0, z1], [x0, 0, z1], [x0, H, z1], [x1, H, z1]);
      if (solid(x - 1, y)) quad(walls, wallUv, [x0, 0, z1], [x0, 0, z0], [x0, H, z0], [x0, H, z1]);
      if (solid(x + 1, y)) quad(walls, wallUv, [x1, 0, z0], [x1, 0, z1], [x1, H, z1], [x1, H, z0]);
    }
  const mesh = (pos: number[], uv: number[], mat: THREE.Material) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, mat));
  };
  mesh(walls, wallUv, mats.wall);
  mesh(floors, floorUv, mats.floor);
  mesh(ceils, ceilUv, mats.ceil);
  if (liquid.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(liquid, 3));
    g.computeVertexNormals();
    const lava = f.zone === 3;
    group.add(new THREE.Mesh(g, stdMat({ color: lava ? '#ff5a1a' : '#0c2a33', emissive: lava ? '#ff4a10' : '#06303a', emissiveIntensity: lava ? 1.4 : 0.5, roughness: lava ? 0.6 : 0.05, metalness: lava ? 0 : 0.6 })));
  }
  // décor de zone (déterministe)
  const emitters: Emitter[] = [];
  let count = 0;
  for (let y = 1; y < f.h - 1; y++)
    for (let x = 1; x < f.w - 1; x++) {
      const c = tile(f, x, y);
      if (!'.,D'.includes(c) || f.objects.has(cellKey(x, y))) continue;
      const nearWall = [solid(x + 1, y), solid(x - 1, y), solid(x, y + 1), solid(x, y - 1)];
      const h = (Math.sin(x * 91.7 + y * 37.3 + f.id * 11.1) * 9999) % 1;
      if (!nearWall.some(Boolean) || Math.abs(h) > 0.16 || count > maxDecor) continue;
      count += 1;
      const d = decorMesh(f.zone, style.glow, x * 31 + y);
      const side = nearWall.findIndex(Boolean);
      const off = 0.36;
      d.position.set(x + (side === 0 ? off : side === 1 ? -off : 0), 0, y + (side === 2 ? off : side === 3 ? -off : 0));
      group.add(d);
      emitters.push({ x: d.position.x, y: 0.3, z: d.position.z, color: f.zone === 3 ? '#ff8a2f' : style.glow, power: f.zone === 3 ? 1.6 : 0.7 });
    }
  if (f.zone === 3)
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) if (tile(f, x, y) === '~') emitters.push({ x, y: 0.1, z: y, color: '#ff5a1a', power: 1.2 });
  return emitters;
}
