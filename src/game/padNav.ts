/**
 * Manette dans la page : chaque bouton est rejoué comme la touche du clavier
 * équivalente (envoyée au contrôle qui a le focus). Quand personne ne s’en
 * sert (un menu : les flèches et Espace n’y ont pas de rôle), la manette
 * déplace le focus vers le contrôle voisin et active celui qui l’a, comme
 * le ferait un clic.
 */
import { focusables, topLayer } from '../ui/focus';
import { PAD_TO_KEY, PadState, type PadEvent, type PadLike } from './gamepad';

type Dir = 'up' | 'down' | 'left' | 'right';

/** Contrôles qu’un appui sur A active comme un clic. */
const ACTIVABLE = 'button, a[href], summary, [role=button], [role=tab], [role=option], input[type=checkbox], input[type=radio]';

function active(): HTMLElement | null {
  const a = document.activeElement;
  return a instanceof HTMLElement && a !== document.body ? a : null;
}

/** Zone où la manette circule : la fenêtre du dessus, sinon toute l’interface. */
function scope(): Element {
  return topLayer() ?? document.getElementById('ui') ?? document.body;
}

/** Contrôle voisin dans la direction demandée (le plus proche à l’écran), sinon le précédent ou le suivant. */
export function neighbour(list: readonly HTMLElement[], from: HTMLElement | null, dir: Dir): HTMLElement | null {
  if (!list.length) return null;
  const i = from ? list.indexOf(from) : -1;
  if (i < 0) return list[0] ?? null;
  const r0 = (from as HTMLElement).getBoundingClientRect();
  const cx = r0.left + r0.width / 2;
  const cy = r0.top + r0.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of list) {
    if (el === from) continue;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    const dx = r.left + r.width / 2 - cx;
    const dy = r.top + r.height / 2 - cy;
    const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
    const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    if (along < 4) continue;
    const score = along + across * 2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) return best;
  const back = dir === 'up' || dir === 'left';
  return list[(i + (back ? -1 : 1) + list.length) % list.length] ?? null;
}

/** Curseur ou liste déroulante : gauche et droite changent la valeur. */
function adjust(el: HTMLElement, dir: Dir): boolean {
  if (dir !== 'left' && dir !== 'right') return false;
  const step = dir === 'right' ? 1 : -1;
  if (el instanceof HTMLInputElement && el.type === 'range') {
    if (step > 0) el.stepUp();
    else el.stepDown();
  } else if (el instanceof HTMLSelectElement) {
    const n = el.selectedIndex + step;
    if (n < 0 || n >= el.options.length) return true;
    el.selectedIndex = n;
  } else return false;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

export class GamepadInput {
  private pad = new PadState();

  /** `exploring` : vraie pendant l’exploration libre, où les flèches déplacent l’équipe et ne naviguent pas. */
  constructor(private exploring: () => boolean) {}

  /** Lit les manettes (à chaque image) et rejoue leurs boutons. */
  poll(dt: number): void {
    const get = typeof navigator !== 'undefined' ? navigator.getGamepads : undefined;
    if (!get) return;
    const pads = (get.call(navigator) ?? []) as ReadonlyArray<PadLike | null>;
    for (const e of this.pad.update(this.pad.read(pads), dt)) this.send(e);
  }

  /** Relâche tout ce qui était tenu (onglet caché). */
  release(): void {
    for (const e of this.pad.releaseAll()) this.send(e);
  }

  private send(e: PadEvent): void {
    const k = PAD_TO_KEY[e.key];
    const target = active() ?? document.body;
    const ev = new KeyboardEvent(e.type === 'up' ? 'keyup' : 'keydown', { key: k.key, code: k.code, bubbles: true, cancelable: true, repeat: e.type === 'repeat' });
    target.dispatchEvent(ev);
    if (e.type === 'up' || ev.defaultPrevented || this.exploring()) return;
    // la touche n’a servi à rien : comportement natif d’un menu
    if (e.key === 'a' && e.type === 'down') this.activate();
    else if (e.key === 'up' || e.key === 'down' || e.key === 'left' || e.key === 'right') this.move(e.key);
  }

  private activate(): void {
    const el = active();
    if (el && el.matches(ACTIVABLE) && scope().contains(el)) el.click();
    else this.move('down');
  }

  private move(dir: Dir): void {
    const el = active();
    const root = scope();
    const inside = el && root.contains(el) ? el : null;
    if (inside && adjust(inside, dir)) return;
    const next = neighbour(focusables(root), inside, dir);
    next?.focus();
    next?.scrollIntoView?.({ block: 'nearest' });
  }
}
