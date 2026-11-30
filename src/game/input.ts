/** Clavier (touches physiques : ZQSD et WASD fonctionnent), manette et gestes tactiles. */
import { GamepadInput } from './padNav';

export type Action = 'fwd' | 'back' | 'left' | 'right' | 'turnL' | 'turnR' | 'use' | 'map' | 'party' | 'menu' | 'oil' | 'auto' | 'confirm';

const KEYMAP: Record<string, Action> = {
  KeyW: 'fwd',
  ArrowUp: 'fwd',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  KeyD: 'right',
  KeyQ: 'turnL',
  ArrowLeft: 'turnL',
  KeyE: 'turnR',
  ArrowRight: 'turnR',
  Space: 'use',
  KeyF: 'use',
  KeyM: 'map',
  Tab: 'map',
  KeyI: 'party',
  KeyC: 'party',
  Escape: 'menu',
  KeyL: 'oil',
  KeyR: 'auto',
  Enter: 'confirm',
  NumpadEnter: 'confirm',
};

export function actionForKey(e: Pick<KeyboardEvent, 'code' | 'key'>): Action | null {
  return KEYMAP[e.code] ?? null;
}

/** Interprète un glissement tactile sur la vue 3D. */
export function actionForSwipe(dx: number, dy: number, minDist = 36): Action | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < minDist) return null;
  if (ax > ay) return dx > 0 ? 'turnL' : 'turnR';
  return dy < 0 ? 'fwd' : 'back';
}

/** Un geste qui commence sur un bouton, un panneau ou une fenêtre ne déplace pas l’équipe. */
const INTERACTIVE = 'button, a, input, select, textarea, label, .panel, .overlay, .story, .dpad, .actions, .minimap';

/** Durée maximale d’un balayage (au-delà : appui long, ignoré). */
export const SWIPE_MAX_MS = 700;

export function swipeAllowed(target: EventTarget | null): boolean {
  const el = target as { closest?: (sel: string) => unknown } | null;
  return !el?.closest?.(INTERACTIVE);
}

/** Touches qui ont un rôle natif dans une page (navigation au clavier, activation des boutons). */
export const NATIVE_KEYS = new Set(['Tab', 'Space', 'Enter', 'NumpadEnter']);

export class Input {
  private held = new Set<Action>();
  private repeatT = 0;
  private last: Action | null = null;
  /** Manette : rejouée comme le clavier, lue à chaque image par `tick`. */
  private pad: GamepadInput;

  /**
   * Les gestes sont écoutés sur toute la page : l’interface (calques plein
   * écran) recouvre la vue 3D, un écouteur posé sur le canvas ne recevait rien.
   */
  /**
   * `exploring` dit si les touches natives (Tab, Espace, Entrée) servent au jeu
   * (exploration, aucune fenêtre ouverte) ; sinon elles gardent leur rôle
   * habituel : Tab parcourt les boutons, Espace et Entrée les activent.
   */
  constructor(
    private onAction: (a: Action) => void,
    target: EventTarget = window,
    private exploring: () => boolean = () => true,
  ) {
    window.addEventListener('keydown', this.down);
    window.addEventListener('keyup', this.up);
    window.addEventListener('blur', () => this.held.clear());
    this.pad = new GamepadInput(exploring);
    // onglet caché : la boucle ne lit plus la manette, rien ne doit rester tenu
    document.addEventListener('visibilitychange', () => document.hidden && this.pad.release());
    let sx = 0;
    let sy = 0;
    let t0 = 0;
    let tracking = false;
    target.addEventListener(
      'touchstart',
      (e) => {
        const t = (e as TouchEvent).touches[0];
        tracking = !!t && swipeAllowed(e.target);
        if (!t || !tracking) return;
        sx = t.clientX;
        sy = t.clientY;
        // heure du toucher lui-même (pas celle où le fil principal, peut-être
        // occupé par le rendu, traite l’événement) : un téléphone lent ne doit
        // pas transformer un balayage rapide en appui long ignoré
        t0 = e.timeStamp;
      },
      { passive: true },
    );
    target.addEventListener(
      'touchend',
      (e) => {
        const t = (e as TouchEvent).changedTouches[0];
        if (!t || !tracking || e.timeStamp - t0 > SWIPE_MAX_MS) return;
        tracking = false;
        const a = actionForSwipe(t.clientX - sx, t.clientY - sy);
        if (a) this.onAction(a);
      },
      { passive: true },
    );
  }

  private down = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const a = actionForKey(e);
    if (!a) return;
    if (NATIVE_KEYS.has(e.code)) {
      if (!this.exploring()) return;
      e.preventDefault();
    }
    if (e.repeat) return;
    this.held.add(a);
    this.last = a;
    this.repeatT = 0.32;
    this.onAction(a);
  };

  private up = (e: KeyboardEvent): void => {
    const a = actionForKey(e);
    if (a) this.held.delete(a);
  };

  /** Répétition douce des déplacements quand une touche reste enfoncée. */
  tick(dt: number, canRepeat: boolean): void {
    this.pad.poll(dt);
    if (!this.last || !this.held.has(this.last)) return;
    if (!['fwd', 'back', 'left', 'right', 'turnL', 'turnR'].includes(this.last)) return;
    this.repeatT -= dt;
    if (this.repeatT <= 0 && canRepeat) {
      this.repeatT = this.last.startsWith('turn') ? 0.26 : 0.2;
      this.onAction(this.last);
    }
  }
}
