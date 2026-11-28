import { FrameGovernor, lowerTier } from '../render/perfGovernor';
import { resolveQuality, type Quality, type QualityPref } from '../render/quality';

/**
 * Qualité adaptative : en « Automatique », si les images ralentissent
 * durablement, on descend d’un palier (haute → moyenne → basse), jamais en
 * dessous ni au-dessus du choix de l’appareil. La vue n’est reconstruite
 * qu’à un moment sûr (exploration au repos), jamais pendant un combat.
 * Un choix manuel dans les options n’est jamais modifié.
 */
export class AdaptiveQuality {
  private gov = new FrameGovernor();
  /** Plafond imposé au mode automatique pour cette session. */
  cap: Quality['name'] | null = null;
  private pending = false;

  constructor(readonly enabled = true) {}

  resolve(pref: QualityPref): Quality {
    return resolveQuality(pref, pref === 'auto' ? (this.cap ?? undefined) : undefined);
  }

  /** Une image rendue de `ms` ; vrai quand la vue doit être reconstruite maintenant. */
  frame(ms: number, pref: QualityPref, current: Quality['name'], safe: boolean): boolean {
    if (!this.enabled || pref !== 'auto') return false;
    if (!this.pending && this.gov.push(ms)) {
      const lower = lowerTier(current);
      if (lower) {
        this.cap = lower;
        this.pending = true;
      }
    }
    if (!this.pending || !safe) return false;
    this.pending = false;
    this.gov.rest();
    return true;
  }

  /** Après un chargement ou une reprise : les premières images ne comptent pas. */
  rest(): void {
    this.gov.rest();
  }

  get lastAvgMs(): number {
    return this.gov.lastAvgMs;
  }
}
