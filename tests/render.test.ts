import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nearestEmitters, type Emitter } from '../src/render/lighting';
import { resolveQuality } from '../src/render/quality';
import { basicMat, disposeTree, isShared, markShared, paramKey, sharedMaterialCount, stdMat } from '../src/render/shared';
import { Rng } from '../src/core/rng';

describe('lumières proches (sans allocation)', () => {
  it('donne les mêmes émetteurs que le tri naïf, dans le même ordre', () => {
    const rng = new Rng(11);
    const out: Emitter[] = [];
    const dist: number[] = [];
    for (let trial = 0; trial < 200; trial++) {
      const list: Emitter[] = Array.from({ length: rng.int(0, 40) }, () => ({ x: rng.next() * 20, y: rng.next(), z: rng.next() * 20, color: '#fff', power: 1 }));
      const px = rng.next() * 20;
      const pz = rng.next() * 20;
      const k = rng.int(0, 4);
      const n = nearestEmitters(list, px, 0.5, pz, k, 36, out, dist);
      const naive = list
        .map((e) => ({ e, d: (e.x - px) ** 2 + (e.y - 0.5) ** 2 + (e.z - pz) ** 2 }))
        .filter((x) => x.d < 36)
        .sort((a, b) => a.d - b.d)
        .slice(0, k)
        .map((x) => x.d);
      expect(n).toBe(naive.length);
      for (let i = 0; i < n; i++) expect(dist[i]).toBeCloseTo(naive[i] as number, 9);
    }
  });
  it('k = 0 ou liste vide : rien', () => {
    expect(nearestEmitters([{ x: 0, y: 0, z: 0, color: '#fff', power: 1 }], 0, 0, 0, 0, 36, [], [])).toBe(0);
    expect(nearestEmitters([], 0, 0, 0, 3, 36, [], [])).toBe(0);
  });
});

describe('ressources GPU partagées', () => {
  it('même jeu de paramètres → même matériau, partagé', () => {
    const n0 = sharedMaterialCount();
    const a = stdMat({ color: '#123456', roughness: 0.5 });
    const b = stdMat({ roughness: 0.5, color: '#123456' });
    expect(a).toBe(b);
    expect(isShared(a)).toBe(true);
    expect(stdMat({ color: '#123456', roughness: 0.6 })).not.toBe(a);
    expect(basicMat({ color: '#123456' })).not.toBe(a);
    expect(sharedMaterialCount()).toBe(n0 + 3);
  });
  it('la clé distingue les textures par identité', () => {
    const t1 = new THREE.Texture();
    const t2 = new THREE.Texture();
    expect(paramKey({ map: t1 })).not.toBe(paramKey({ map: t2 }));
    expect(paramKey({ map: t1, a: 1 })).toBe(paramKey({ a: 1, map: t1 }));
    expect(paramKey({ emissive: new THREE.Color('#ff0000') })).toBe(paramKey({ emissive: new THREE.Color(1, 0, 0) }));
  });
  it('disposeTree libère le propre, épargne le partagé', () => {
    const g = new THREE.Group();
    const ownGeo = new THREE.BoxGeometry();
    const ownMat = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    const sharedTex = markShared(new THREE.Texture());
    const spriteMat = new THREE.SpriteMaterial({ map: sharedTex });
    const shared = stdMat({ color: '#abcdef' });
    const child = new THREE.Group();
    child.add(new THREE.Mesh(new THREE.BoxGeometry(), shared), new THREE.Sprite(spriteMat));
    g.add(new THREE.Mesh(ownGeo, ownMat), child);
    const spies = {
      geo: vi.spyOn(ownGeo, 'dispose'),
      mat: vi.spyOn(ownMat, 'dispose'),
      map: vi.spyOn(ownMat.map as THREE.Texture, 'dispose'),
      shared: vi.spyOn(shared, 'dispose'),
      sharedTex: vi.spyOn(sharedTex, 'dispose'),
      sprite: vi.spyOn(spriteMat, 'dispose'),
    };
    disposeTree(g);
    expect(g.children).toHaveLength(0);
    expect(spies.geo).toHaveBeenCalled();
    expect(spies.mat).toHaveBeenCalled();
    expect(spies.map).toHaveBeenCalled();
    expect(spies.sprite).toHaveBeenCalled();
    expect(spies.shared).not.toHaveBeenCalled();
    expect(spies.sharedTex).not.toHaveBeenCalled();
  });
});

describe('qualité graphique', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (dpr: number, touch: boolean) => {
    vi.stubGlobal('window', { devicePixelRatio: dpr, ...(touch ? { ontouchstart: null } : {}) });
    vi.stubGlobal('navigator', { maxTouchPoints: touch ? 5 : 0 });
  };
  it('plafonne la densité de pixels selon le palier', () => {
    stub(3, false);
    expect(resolveQuality('haute').pixelRatio).toBe(2);
    expect(resolveQuality('moyenne').pixelRatio).toBe(1.5);
    expect(resolveQuality('basse').pixelRatio).toBe(1);
  });
  it('« auto » choisit le palier moyen sur écran tactile, haut sinon', () => {
    stub(3, true);
    const q = resolveQuality('auto');
    expect(q.name).toBe('moyenne');
    expect(q.pixelRatio).toBeLessThanOrEqual(1.5);
    expect(q.antialias).toBe(false);
    stub(1, false);
    expect(resolveQuality('auto').name).toBe('haute');
  });
  it('ne dépasse jamais la densité réelle de l’écran', () => {
    stub(1, false);
    expect(resolveQuality('haute').pixelRatio).toBe(1);
  });
  it('les paliers bas allègent lumières, particules et décor', () => {
    stub(2, false);
    const [b, m, h] = (['basse', 'moyenne', 'haute'] as const).map((q) => resolveQuality(q));
    expect(b.particles).toBeLessThan(m.particles);
    expect(m.particles).toBeLessThan(h.particles);
    expect(b.propLights).toBeLessThan(h.propLights);
    expect(b.decor).toBeLessThan(h.decor);
  });
});
