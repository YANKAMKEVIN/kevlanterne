import { minTier } from './perfGovernor';

/** Paliers de qualité graphique ; « auto » choisit selon l’appareil. */
export type QualityPref = 'auto' | 'basse' | 'moyenne' | 'haute';

export interface Quality {
  name: Exclude<QualityPref, 'auto'>;
  pixelRatio: number;
  antialias: boolean;
  propLights: number;
  particles: number;
  decor: number;
}

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);
}

/**
 * Paramètres d’un palier. En « auto », `autoCap` plafonne le palier choisi
 * selon l’appareil (baisse automatique quand les images ralentissent).
 */
export function resolveQuality(pref: QualityPref, autoCap?: Quality['name']): Quality {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const device: Quality['name'] = isTouchDevice() ? 'moyenne' : 'haute';
  const name: Quality['name'] = pref === 'auto' ? (autoCap ? minTier(device, autoCap) : device) : pref;
  switch (name) {
    case 'basse':
      return { name, pixelRatio: Math.min(dpr, 1), antialias: false, propLights: 1, particles: 60, decor: 40 };
    case 'moyenne':
      return { name, pixelRatio: Math.min(dpr, 1.5), antialias: false, propLights: 2, particles: 140, decor: 90 };
    default:
      return { name, pixelRatio: Math.min(dpr, 2), antialias: true, propLights: 3, particles: 260, decor: 160 };
  }
}
