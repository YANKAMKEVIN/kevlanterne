import * as THREE from 'three';

/**
 * Ressources GPU partagées : matériaux et textures mis en cache une fois pour
 * toutes et réutilisés d’un étage à l’autre. `disposeTree` libère tout ce qui
 * n’est pas partagé (géométries, matériaux et textures propres à un objet),
 * sans jamais toucher aux ressources du cache.
 */
const sharedSet = new WeakSet<object>();

export function markShared<T extends object>(r: T): T {
  sharedSet.add(r);
  return r;
}

export function isShared(r: object): boolean {
  return sharedSet.has(r);
}

/** Clé stable d’un jeu de paramètres (les textures et couleurs par identité/valeur). */
export function paramKey(p: Record<string, unknown>): string {
  return Object.keys(p)
    .sort()
    .map((k) => {
      const v = p[k];
      if (v instanceof THREE.Texture) return `${k}=tex:${v.uuid}`;
      if (v instanceof THREE.Color) return `${k}=#${v.getHexString()}`;
      return `${k}=${String(v)}`;
    })
    .join(';');
}

const matCache = new Map<string, THREE.Material>();

function cached<M extends THREE.Material>(kind: string, p: Record<string, unknown>, make: () => M): M {
  const key = `${kind}|${paramKey(p)}`;
  let m = matCache.get(key) as M | undefined;
  if (!m) {
    m = markShared(make());
    matCache.set(key, m);
  }
  return m;
}

export const stdMat = (p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial =>
  cached('std', p as Record<string, unknown>, () => new THREE.MeshStandardMaterial(p));
export const basicMat = (p: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial =>
  cached('basic', p as Record<string, unknown>, () => new THREE.MeshBasicMaterial(p));
export const spriteMat = (p: THREE.SpriteMaterialParameters): THREE.SpriteMaterial =>
  cached('sprite', p as Record<string, unknown>, () => new THREE.SpriteMaterial(p));

/** Nombre de matériaux partagés (tests, diagnostic). */
export function sharedMaterialCount(): number {
  return matCache.size;
}

const TEX_SLOTS = ['map', 'normalMap', 'emissiveMap', 'alphaMap', 'roughnessMap'] as const;

function disposeMaterial(m: THREE.Material): void {
  if (isShared(m)) return;
  const rec = m as unknown as Record<string, unknown>;
  for (const slot of TEX_SLOTS) {
    const t = rec[slot];
    if (t instanceof THREE.Texture && !isShared(t)) t.dispose();
  }
  m.dispose();
}

/** Retire et libère tous les enfants d’un groupe (hors ressources partagées). */
export function disposeTree(g: THREE.Object3D): void {
  for (const c of [...g.children]) {
    g.remove(c);
    c.traverse((o) => {
      const any = o as THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
      if (any.geometry && !isShared(any.geometry)) any.geometry.dispose();
      const mat = any.material;
      if (Array.isArray(mat)) mat.forEach(disposeMaterial);
      else if (mat) disposeMaterial(mat);
    });
  }
}
