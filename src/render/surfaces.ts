import * as THREE from 'three';
import { markShared, stdMat } from './shared';
import { doorTexture } from './texKit';
import { slabTextures, wallTextures, type SurfaceSet, type ZoneStyle } from './textures';

/**
 * Matériaux de murs, sols et plafonds par zone, peints une seule fois puis
 * partagés : revenir dans une zone déjà visitée ne recrée ni texture ni
 * matériau (pas de fuite de mémoire GPU au fil des étages).
 */
export interface ZoneMaterials {
  wall: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  ceil: THREE.MeshStandardMaterial;
}

const zoneCache = new Map<number, ZoneMaterials>();

function shareSet(set: SurfaceSet): SurfaceSet {
  markShared(set.map);
  markShared(set.normal);
  if (set.emissive) markShared(set.emissive);
  return set;
}

export function zoneMaterials(st: ZoneStyle): ZoneMaterials {
  const hit = zoneCache.get(st.id);
  if (hit) return hit;
  const w = shareSet(wallTextures(st));
  const fl = shareSet(slabTextures(st, false));
  const ce = shareSet(slabTextures(st, true));
  const mats: ZoneMaterials = {
    wall: stdMat({ map: w.map, normalMap: w.normal, roughness: 0.9, metalness: st.id === 3 ? 0.35 : 0.05, ...(w.emissive ? { emissiveMap: w.emissive, emissive: new THREE.Color(st.glow), emissiveIntensity: 0.45 } : {}) }),
    floor: stdMat({ map: fl.map, normalMap: fl.normal, roughness: st.wet ? 0.35 : 0.85, metalness: st.wet ? 0.25 : 0.05 }),
    ceil: stdMat({ map: ce.map, normalMap: ce.normal, roughness: 0.95 }),
  };
  zoneCache.set(st.id, mats);
  return mats;
}

let door: THREE.Texture | null = null;
export function sharedDoorTexture(): THREE.Texture {
  door ??= markShared(doorTexture());
  return door;
}

const canvasTex = new WeakMap<HTMLCanvasElement, THREE.CanvasTexture>();
/** Texture partagée d’un canvas déjà mis en cache (monstres, marchand). */
export function canvasTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  let t = canvasTex.get(c);
  if (!t) {
    t = markShared(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    canvasTex.set(c, t);
  }
  return t;
}

/** Sprite face caméra : matériau propre (teinte animée), texture partagée. */
export function spriteOf(c: HTMLCanvasElement, size: number): THREE.Sprite {
  const m = new THREE.SpriteMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false, fog: true });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}
