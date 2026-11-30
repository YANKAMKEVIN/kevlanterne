/**
 * Manette (disposition « standard » du navigateur) : chaque bouton devient la
 * touche du clavier qui fait la même chose, si bien que la manette suit
 * exactement les règles du clavier (fenêtres, combat, exploration).
 *
 * Cette partie est pure (testée sous Node) : elle transforme l’état des
 * boutons à chaque image en appuis, relâchements et répétitions.
 */

export type PadKey = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'back' | 'start';

export const PAD_KEYS: readonly PadKey[] = ['up', 'down', 'left', 'right', 'a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start'];

/** Indices des boutons de la disposition standard (W3C Gamepad, « standard »). */
const BUTTON_INDEX: Record<PadKey, number> = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };

/** Touche du clavier équivalente à chaque bouton. */
export const PAD_TO_KEY: Record<PadKey, { code: string; key: string }> = {
  up: { code: 'ArrowUp', key: 'ArrowUp' }, // avancer ; contrôle précédent dans un menu
  down: { code: 'ArrowDown', key: 'ArrowDown' }, // reculer ; contrôle suivant
  left: { code: 'ArrowLeft', key: 'ArrowLeft' }, // tourner à gauche
  right: { code: 'ArrowRight', key: 'ArrowRight' }, // tourner à droite
  a: { code: 'Space', key: ' ' }, // interagir ; valider
  b: { code: 'Escape', key: 'Escape' }, // retour, fermer, annuler l’ordre
  x: { code: 'KeyL', key: 'l' }, // huile dans la lanterne
  y: { code: 'KeyM', key: 'm' }, // carte
  lb: { code: 'KeyA', key: 'a' }, // pas de côté à gauche
  rb: { code: 'KeyD', key: 'd' }, // pas de côté à droite
  lt: { code: 'KeyR', key: 'r' }, // combat : ordres automatiques du tour
  rt: { code: 'KeyR', key: 'r' },
  back: { code: 'KeyI', key: 'i' }, // équipe
  start: { code: 'Escape', key: 'Escape' }, // pause
};

/** Seuils du stick gauche (hystérésis : pas de clignotement autour du seuil). */
export const STICK_ON = 0.55;
export const STICK_OFF = 0.35;
/** Répétition des directions tenues : premier délai, puis cadence (s). */
export const REPEAT_FIRST = 0.4;
export const REPEAT_EVERY = 0.16;

export interface PadEvent {
  key: PadKey;
  type: 'down' | 'up' | 'repeat';
}

/** Ce qu’on lit d’une manette (sous-ensemble de `Gamepad`, simulable en test). */
export interface PadLike {
  connected?: boolean;
  buttons: ReadonlyArray<{ pressed: boolean; value?: number } | undefined>;
  axes: ReadonlyArray<number>;
}

const DIRS: ReadonlySet<PadKey> = new Set(['up', 'down', 'left', 'right']);

export class PadState {
  private held = new Map<PadKey, boolean>();
  private repeatT = new Map<PadKey, number>();
  private stick = { up: false, down: false, left: false, right: false };
  /** Tableau réutilisé à chaque image (pas d’allocation dans la boucle). */
  private out: PadEvent[] = [];
  private pool: PadEvent[] = [];
  private now = new Set<PadKey>();
  private static readonly NONE: ReadonlySet<PadKey> = new Set();

  /** Boutons enfoncés sur l’ensemble des manettes branchées (le stick gauche compte comme la croix). */
  read(pads: ReadonlyArray<PadLike | null | undefined>): ReadonlySet<PadKey> {
    const now = this.now;
    now.clear();
    let ax = 0;
    let ay = 0;
    for (const p of pads) {
      if (!p || p.connected === false) continue;
      for (const k of PAD_KEYS) {
        const b = p.buttons[BUTTON_INDEX[k]];
        if (b && (b.pressed || (b.value ?? 0) > 0.5)) now.add(k);
      }
      if (Math.abs(p.axes[0] ?? 0) > Math.abs(ax)) ax = p.axes[0] ?? 0;
      if (Math.abs(p.axes[1] ?? 0) > Math.abs(ay)) ay = p.axes[1] ?? 0;
    }
    const st = this.stick;
    st.left = st.left ? ax < -STICK_OFF : ax < -STICK_ON;
    st.right = st.right ? ax > STICK_OFF : ax > STICK_ON;
    st.up = st.up ? ay < -STICK_OFF : ay < -STICK_ON;
    st.down = st.down ? ay > STICK_OFF : ay > STICK_ON;
    // une diagonale du stick ne donne qu’une direction : celle qui domine
    if ((st.left || st.right) && (st.up || st.down)) {
      if (Math.abs(ax) >= Math.abs(ay)) st.up = st.down = false;
      else st.left = st.right = false;
    }
    if (st.up) now.add('up');
    if (st.down) now.add('down');
    if (st.left) now.add('left');
    if (st.right) now.add('right');
    return now;
  }

  /** Appuis, relâchements et répétitions depuis l’image précédente. */
  update(pressed: ReadonlySet<PadKey>, dt: number): readonly PadEvent[] {
    for (const e of this.out) this.pool.push(e);
    this.out.length = 0;
    for (const k of PAD_KEYS) {
      const was = this.held.get(k) ?? false;
      const is = pressed.has(k);
      if (is && !was) {
        this.emit(k, 'down');
        this.repeatT.set(k, REPEAT_FIRST);
      } else if (!is && was) this.emit(k, 'up');
      else if (is && DIRS.has(k)) {
        const t = (this.repeatT.get(k) ?? REPEAT_FIRST) - dt;
        if (t <= 0) {
          this.emit(k, 'repeat');
          this.repeatT.set(k, REPEAT_EVERY);
        } else this.repeatT.set(k, t);
      }
      this.held.set(k, is);
    }
    return this.out;
  }

  /** Tout relâcher (manette débranchée, onglet caché). */
  releaseAll(): readonly PadEvent[] {
    return this.update(PadState.NONE, 0);
  }

  private emit(key: PadKey, type: PadEvent['type']): void {
    const e = this.pool.pop() ?? { key, type };
    e.key = key;
    e.type = type;
    this.out.push(e);
  }
}
