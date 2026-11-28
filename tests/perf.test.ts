import { describe, expect, it } from 'vitest';
import { FrameGovernor, IGNORE_MS, lowerTier, minTier } from '../src/render/perfGovernor';
import { AdaptiveQuality } from '../src/game/adaptive';
import { resolveQuality } from '../src/render/quality';

const opts = { window: 10, slowMs: 28, slowShare: 0.7, warmup: 3 };
const feed = (g: FrameGovernor, ms: number, n: number): boolean[] => Array.from({ length: n }, () => g.push(ms));

describe('surveillance des images (FrameGovernor)', () => {
  it('ignore l’échauffement puis juge chaque fenêtre', () => {
    const g = new FrameGovernor(opts);
    const r = feed(g, 40, 13);
    expect(r.slice(0, 12).every((x) => !x)).toBe(true);
    expect(r[12]).toBe(true);
    expect(g.lastAvgMs).toBe(40);
  });
  it('un appareil fluide n’est jamais déclassé', () => {
    const g = new FrameGovernor(opts);
    expect(feed(g, 16.7, 1000).some(Boolean)).toBe(false);
    expect(g.lastAvgMs).toBeCloseTo(16.7, 5);
  });
  it('quelques à-coups isolés ne suffisent pas (moins de 70 % d’images lentes)', () => {
    const g = new FrameGovernor(opts);
    feed(g, 16, 3);
    const r: boolean[] = [];
    for (let i = 0; i < 100; i++) r.push(g.push(i % 3 === 0 ? 60 : 16));
    expect(r.some(Boolean)).toBe(false);
  });
  it('pile au seuil : 7 images lentes sur 10 déclenchent', () => {
    const g = new FrameGovernor({ ...opts, warmup: 0 });
    const r: boolean[] = [];
    for (let i = 0; i < 10; i++) r.push(g.push(i < 7 ? 30 : 10));
    expect(r[9]).toBe(true);
    const g2 = new FrameGovernor({ ...opts, warmup: 0 });
    const r2: boolean[] = [];
    for (let i = 0; i < 10; i++) r2.push(g2.push(i < 6 ? 30 : 10));
    expect(r2[9]).toBe(false);
  });
  it('les images hors norme (onglet repris, chargement) sont ignorées', () => {
    const g = new FrameGovernor({ ...opts, warmup: 0 });
    expect(feed(g, IGNORE_MS + 1, 50).some(Boolean)).toBe(false);
    expect(feed(g, 0, 50).some(Boolean)).toBe(false);
    expect(feed(g, Number.NaN, 50).some(Boolean)).toBe(false);
    expect(g.lastAvgMs).toBe(0);
  });
  it('rest() efface la fenêtre en cours et relance l’échauffement', () => {
    const g = new FrameGovernor(opts);
    feed(g, 40, 3 + 9);
    g.rest(2);
    const r = feed(g, 40, 12);
    expect(r.findIndex(Boolean)).toBe(11);
  });
});

describe('paliers', () => {
  it('descend haute → moyenne → basse puis s’arrête', () => {
    expect(lowerTier('haute')).toBe('moyenne');
    expect(lowerTier('moyenne')).toBe('basse');
    expect(lowerTier('basse')).toBeNull();
  });
  it('minTier garde le plus bas', () => {
    expect(minTier('haute', 'moyenne')).toBe('moyenne');
    expect(minTier('basse', 'haute')).toBe('basse');
    expect(minTier('moyenne', 'moyenne')).toBe('moyenne');
  });
  it('le plafond ne touche que le mode automatique', () => {
    expect(resolveQuality('auto', 'basse').name).toBe('basse');
    expect(resolveQuality('haute', 'basse').name).toBe('haute');
    // hors navigateur, « auto » = haute ; un plafond plus haut ne remonte jamais
    expect(resolveQuality('auto', 'haute').name).toBe('haute');
  });
});

describe('qualité adaptative (AdaptiveQuality)', () => {
  const slowFrames = (a: AdaptiveQuality, pref: 'auto' | 'haute', cur: 'haute' | 'moyenne' | 'basse', safe: boolean, n = 400): number => {
    let rebuilds = 0;
    for (let i = 0; i < n; i++) if (a.frame(45, pref, cur, safe)) rebuilds++;
    return rebuilds;
  };

  it('en automatique, des images lentes font baisser d’un palier', () => {
    const a = new AdaptiveQuality();
    expect(slowFrames(a, 'auto', 'haute', true, 200)).toBe(1);
    expect(a.cap).toBe('moyenne');
    expect(a.resolve('auto').name).toBe('moyenne');
    expect(a.lastAvgMs).toBe(45);
  });
  it('un choix manuel n’est jamais modifié', () => {
    const a = new AdaptiveQuality();
    expect(slowFrames(a, 'haute', 'haute', true, 2000)).toBe(0);
    expect(a.cap).toBeNull();
    expect(a.resolve('haute').name).toBe('haute');
  });
  it('attend un moment sûr (pas de reconstruction en combat)', () => {
    const a = new AdaptiveQuality();
    expect(slowFrames(a, 'auto', 'haute', false, 200)).toBe(0);
    expect(a.cap).toBe('moyenne');
    expect(a.frame(45, 'auto', 'haute', true)).toBe(true);
    expect(a.frame(45, 'auto', 'moyenne', true)).toBe(false);
  });
  it('au plus bas, plus rien ne change', () => {
    const a = new AdaptiveQuality();
    expect(slowFrames(a, 'auto', 'basse', true, 2000)).toBe(0);
    expect(a.cap).toBeNull();
  });
  it('désactivée (tests), elle ne fait rien', () => {
    const a = new AdaptiveQuality(false);
    expect(slowFrames(a, 'auto', 'haute', true, 2000)).toBe(0);
  });
  it('descend au plus de deux paliers sur une longue session lente', () => {
    const a = new AdaptiveQuality();
    let cur: 'haute' | 'moyenne' | 'basse' = 'haute';
    let rebuilds = 0;
    for (let i = 0; i < 5000; i++)
      if (a.frame(45, 'auto', cur, true)) {
        rebuilds++;
        cur = a.resolve('auto').name;
      }
    expect(rebuilds).toBe(2);
    expect(cur).toBe('basse');
  });
});
