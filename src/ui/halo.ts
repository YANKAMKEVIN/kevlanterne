/**
 * Le halo de la lanterne : l’interface n’existe que dans sa lumière. Un seul calque fixe à la
 * taille de l’écran (voir theme/halo.css), dont le centre est donné par deux variables CSS : il
 * vient où l’on touche, suit la souris ou le focus du clavier, et revient se poser sur la flamme
 * de l’écran quand on en change. Aucune animation : le calque n’est repeint que lorsqu’il change
 * de place (le rendu logiciel de l’émulateur Android ne recompose rien entre deux touchers).
 * Avec « mouvement réduit », le halo reste posé et ne suit plus rien.
 */

export interface Point {
  x: number;
  y: number;
}

/** Écrans où le halo est celui de la lanterne du jeu : le calque d’interface y est éteint. */
const SANS_HALO = new Set(['dungeon', 'battle']);

/** Point de repos : le centre de l’élément porteur de la flamme, sinon un peu au-dessus du centre de l’écran. */
export function haloRepos(ancre: { left: number; top: number; width: number; height: number } | null, w: number, h: number): Point {
  if (ancre && ancre.width > 0 && ancre.height > 0) return { x: Math.round(ancre.left + ancre.width / 2), y: Math.round(ancre.top + ancre.height / 2) };
  return { x: Math.round(w / 2), y: Math.round(h * 0.45) };
}

export class Halo {
  readonly el: HTMLElement;
  private at: Point = { x: -1, y: -1 };
  private readonly observer: MutationObserver | null = null;

  constructor(
    private readonly doc: Document = document,
    private readonly win: Window = window,
  ) {
    this.el = doc.createElement('div');
    this.el.className = 'halo';
    this.el.setAttribute('aria-hidden', 'true');
    doc.body.append(this.el);
    win.addEventListener('pointermove', this.onPointer, { passive: true });
    win.addEventListener('pointerdown', this.onPointer, { passive: true });
    doc.addEventListener('focusin', this.onFocus);
    win.addEventListener('resize', this.repos);
    if (typeof MutationObserver === 'function') {
      // l’écran change (titre, création, Morne…) : le halo revient sur la flamme du nouvel écran
      this.observer = new MutationObserver(() => this.reposBientot());
      this.observer.observe(doc.body, { attributes: true, attributeFilter: ['data-screen'] });
    }
    this.repos();
    this.reposBientot();
  }

  /** Le halo est-il affiché sur l’écran en cours ? */
  get actif(): boolean {
    return !SANS_HALO.has(this.doc.body.dataset.screen ?? '');
  }

  private get fixe(): boolean {
    return typeof this.win.matchMedia === 'function' && this.win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Pose le halo en un point de l’écran (pixels CSS). */
  moveTo(x: number, y: number): void {
    const p = { x: Math.round(x), y: Math.round(y) };
    if (p.x === this.at.x && p.y === this.at.y) return;
    this.at = p;
    this.el.style.setProperty('--hx', `${p.x}px`);
    this.el.style.setProperty('--hy', `${p.y}px`);
  }

  /** Ramène le halo sur la flamme de l’écran (`[data-halo]`), ou vers le centre. */
  readonly repos = (): void => {
    if (!this.actif) return;
    const ancre = this.doc.querySelector<HTMLElement>('[data-halo]');
    const p = haloRepos(ancre?.getBoundingClientRect() ?? null, this.win.innerWidth, this.win.innerHeight);
    this.moveTo(p.x, p.y);
  };

  private reposBientot(): void {
    // une fois l’écran posé et mis en page
    if (typeof this.win.requestAnimationFrame === 'function') this.win.requestAnimationFrame(this.repos);
  }

  private readonly onPointer = (e: PointerEvent): void => {
    if (!this.actif || this.fixe) return;
    // au doigt, le halo vient où l’on touche ; à la souris, il la suit
    if (e.type === 'pointermove' && e.pointerType !== 'mouse') return;
    this.moveTo(e.clientX, e.clientY);
  };

  private readonly onFocus = (e: FocusEvent): void => {
    if (!this.actif || this.fixe) return;
    const t = e.target;
    if (!(t instanceof HTMLElement) || !t.matches(':focus-visible')) return;
    const r = t.getBoundingClientRect();
    this.moveTo(r.left + r.width / 2, r.top + r.height / 2);
  };

  dispose(): void {
    this.observer?.disconnect();
    this.win.removeEventListener('pointermove', this.onPointer);
    this.win.removeEventListener('pointerdown', this.onPointer);
    this.doc.removeEventListener('focusin', this.onFocus);
    this.win.removeEventListener('resize', this.repos);
    this.el.remove();
  }
}
