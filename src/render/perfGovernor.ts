import type { Quality } from './quality';

/**
 * Surveille la durée des images et dit quand l’appareil peine durablement.
 * Sans allocation : deux compteurs et une somme par fenêtre d’images.
 * Les images très longues (onglet repris, chargement d’étage) sont ignorées,
 * de même que les premières images après une reconstruction de la vue.
 */
export interface GovernorOpts {
  /** Images par fenêtre de mesure. */
  window: number;
  /** Au-delà, une image compte comme lente (ms ; 28 ms ≈ 36 images/s). */
  slowMs: number;
  /** Part d’images lentes qui déclenche la baisse. */
  slowShare: number;
  /** Images ignorées au départ et après chaque baisse. */
  warmup: number;
}

export const GOVERNOR_DEFAULTS: GovernorOpts = { window: 90, slowMs: 28, slowShare: 0.7, warmup: 30 };

/** Durée maximale prise en compte : au-delà, ce n’est pas du rendu (pause, chargement). */
export const IGNORE_MS = 1000;

export class FrameGovernor {
  private n = 0;
  private slow = 0;
  private sum = 0;
  private skip: number;
  /** Moyenne (ms) de la dernière fenêtre complète ; 0 tant qu’aucune. */
  lastAvgMs = 0;

  constructor(private o: GovernorOpts = GOVERNOR_DEFAULTS) {
    this.skip = o.warmup;
  }

  /** Ajoute une image ; vrai quand la fenêtre qui se termine était majoritairement lente. */
  push(ms: number): boolean {
    if (!(ms > 0) || ms > IGNORE_MS) return false;
    if (this.skip > 0) {
      this.skip--;
      return false;
    }
    this.n++;
    this.sum += ms;
    if (ms > this.o.slowMs) this.slow++;
    if (this.n < this.o.window) return false;
    const verdict = this.slow >= this.o.slowShare * this.n;
    this.lastAvgMs = this.sum / this.n;
    this.n = this.slow = this.sum = 0;
    return verdict;
  }

  /** Repart de zéro (vue reconstruite, étage chargé) en ignorant quelques images. */
  rest(frames = this.o.warmup): void {
    this.skip = frames;
    this.n = this.slow = this.sum = 0;
  }
}

const ORDER: Quality['name'][] = ['haute', 'moyenne', 'basse'];

/** Palier juste en dessous, ou null si déjà au plus bas. */
export function lowerTier(name: Quality['name']): Quality['name'] | null {
  return ORDER[ORDER.indexOf(name) + 1] ?? null;
}

/** Le plus bas des deux paliers. */
export function minTier(a: Quality['name'], b: Quality['name']): Quality['name'] {
  return ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b;
}
