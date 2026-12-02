import { guideHint, HAND_PATH, type GuideTarget } from '../core/guide';
import { h } from './dom';

const SVG = 'http://www.w3.org/2000/svg';

/**
 * Main fantôme du premier geste : elle se pose sur la commande à toucher, qui
 * s’éclaire, pendant que le reste de l’interface et la vue s’assombrissent.
 * Rien ne prend les touchers (pointer-events: none) : on touche « à travers ».
 */
export class GuideHand {
  private current: GuideTarget | null = null;
  private readonly hand: SVGSVGElement;
  private readonly hint = h('div.guide-hint', { role: 'status', 'aria-live': 'polite' });
  private readonly veil = h('div.guide-veil', { 'aria-hidden': 'true' });

  constructor(private readonly hud: HTMLElement) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('guide-hand');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', HAND_PATH);
    svg.append(path);
    this.hand = svg;
  }

  /** Désigne une commande du pavé, ou retire le guidage (null). */
  show(t: GuideTarget | null): void {
    if (t === this.current) return;
    this.current = t;
    this.hud.querySelectorAll('.guide-target').forEach((e) => e.classList.remove('guide-target'));
    const btn = t ? this.hud.querySelector<HTMLElement>(`.dpad [data-act="${t}"]`) : null;
    if (!t || !btn) {
      this.current = null;
      this.hand.remove();
      this.hint.remove();
      this.veil.remove();
      this.hud.classList.remove('guiding');
      return;
    }
    btn.classList.add('guide-target');
    btn.append(this.hand);
    const hint = guideHint(t);
    // L’équivalent clavier ne s’affiche que s’il y a un clavier (souris fine, survol) : jamais sur un téléphone.
    const clavier = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
    this.hint.replaceChildren(h('b', {}, hint.touch), ...(clavier ? [h('small', {}, hint.keys)] : []));
    btn.parentElement?.append(this.hint);
    this.hud.prepend(this.veil);
    this.hud.classList.add('guiding');
  }

  get active(): GuideTarget | null {
    return this.current;
  }
}
