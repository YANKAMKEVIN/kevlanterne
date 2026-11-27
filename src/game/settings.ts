import type { QualityPref } from '../render/quality';
import type { Store } from '../core/save';

export interface Settings {
  quality: QualityPref;
  sfx: number;
  music: number;
  /** Vitesse d’affichage des combats (1 = normale). */
  battleSpeed: number;
  /** Pas animés (désactivable pour aller plus vite). */
  smoothMoves: boolean;
  lastSlot: number;
}

export const DEFAULT_SETTINGS: Settings = { quality: 'auto', sfx: 0.8, music: 0.55, battleSpeed: 1, smoothMoves: true, lastSlot: 0 };
const KEY = 'kevlanterne.settings';

const clamp = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export function loadSettings(store: Store): Settings {
  try {
    const raw = store.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const x = JSON.parse(raw) as Partial<Settings>;
    const q: QualityPref[] = ['auto', 'basse', 'moyenne', 'haute'];
    return {
      quality: q.includes(x.quality as QualityPref) ? (x.quality as QualityPref) : 'auto',
      sfx: clamp(x.sfx, 0, 1, DEFAULT_SETTINGS.sfx),
      music: clamp(x.music, 0, 1, DEFAULT_SETTINGS.music),
      battleSpeed: clamp(x.battleSpeed, 0.5, 4, 1),
      smoothMoves: typeof x.smoothMoves === 'boolean' ? x.smoothMoves : true,
      lastSlot: Math.round(clamp(x.lastSlot, 0, 2, 0)),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(store: Store, s: Settings): void {
  try {
    store.setItem(KEY, JSON.stringify(s));
  } catch {
    /* stockage plein ou interdit : on continue sans */
  }
}

/** Accès au stockage du navigateur, avec repli en mémoire. */
export function browserStore(): Store {
  try {
    const t = '__kl_test';
    window.localStorage.setItem(t, '1');
    window.localStorage.removeItem(t);
    return window.localStorage;
  } catch {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  }
}
