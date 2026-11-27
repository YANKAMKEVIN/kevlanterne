/** Clavier (touches physiques : ZQSD et WASD fonctionnent) et gestes tactiles. */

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

export class Input {
  private held = new Set<Action>();
  private repeatT = 0;
  private last: Action | null = null;

  constructor(
    private onAction: (a: Action) => void,
    target: HTMLElement,
  ) {
    window.addEventListener('keydown', this.down);
    window.addEventListener('keyup', this.up);
    window.addEventListener('blur', () => this.held.clear());
    let sx = 0;
    let sy = 0;
    let t0 = 0;
    target.addEventListener(
      'touchstart',
      (e) => {
        const t = e.touches[0];
        if (!t) return;
        sx = t.clientX;
        sy = t.clientY;
        t0 = performance.now();
      },
      { passive: true },
    );
    target.addEventListener(
      'touchend',
      (e) => {
        const t = e.changedTouches[0];
        if (!t || performance.now() - t0 > 700) return;
        const a = actionForSwipe(t.clientX - sx, t.clientY - sy);
        if (a) this.onAction(a);
      },
      { passive: true },
    );
  }

  private down = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const a = actionForKey(e);
    if (!a) return;
    if (a === 'map' || a === 'use') e.preventDefault();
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
    if (!this.last || !this.held.has(this.last)) return;
    if (!['fwd', 'back', 'left', 'right', 'turnL', 'turnR'].includes(this.last)) return;
    this.repeatT -= dt;
    if (this.repeatT <= 0 && canRepeat) {
      this.repeatT = this.last.startsWith('turn') ? 0.26 : 0.2;
      this.onAction(this.last);
    }
  }
}
