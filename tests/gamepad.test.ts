// @vitest-environment jsdom
/**
 * Manette : appuis, relâchements et répétitions (pur), stick avec hystérésis,
 * puis dans un vrai DOM : boutons rejoués comme le clavier, navigation et
 * activation dans les menus, fenêtres qui gardent la manette pour elles.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PadState, PAD_TO_KEY, REPEAT_EVERY, REPEAT_FIRST, type PadKey, type PadLike } from '../src/game/gamepad';
import { GamepadInput, neighbour } from '../src/game/padNav';
import { Input, type Action } from '../src/game/input';
import { modal } from '../src/ui/dom';
import { layerCount } from '../src/ui/focus';
import { optionsModal, storyScreen } from '../src/ui/menus';
import { DEFAULT_SETTINGS } from '../src/game/settings';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
if (!Element.prototype.animate) Element.prototype.animate = (() => ({ cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate'];

const IDX: Record<string, number> = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
function pad(pressed: string[] = [], axes: number[] = [0, 0]): PadLike {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.some((k) => IDX[k] === i), value: 0 }));
  return { connected: true, buttons, axes };
}
const keys = (evs: readonly { key: PadKey; type: string }[]): string[] => evs.map((e) => `${e.type}:${e.key}`);

describe('manette : état des boutons', () => {
  it('un appui, une répétition des directions tenues, un relâchement', () => {
    const p = new PadState();
    expect(keys(p.update(p.read([pad(['up'])]), 0.016))).toEqual(['down:up']);
    expect(keys(p.update(p.read([pad(['up'])]), REPEAT_FIRST - 0.05))).toEqual([]);
    expect(keys(p.update(p.read([pad(['up'])]), 0.06))).toEqual(['repeat:up']);
    expect(keys(p.update(p.read([pad(['up'])]), REPEAT_EVERY + 0.001))).toEqual(['repeat:up']);
    expect(keys(p.update(p.read([pad([])]), 0.016))).toEqual(['up:up']);
  });
  it('les boutons d’action ne se répètent pas', () => {
    const p = new PadState();
    expect(keys(p.update(p.read([pad(['a'])]), 0.016))).toEqual(['down:a']);
    expect(keys(p.update(p.read([pad(['a'])]), 3))).toEqual([]);
  });
  it('stick gauche : seuil, hystérésis, diagonale ramenée à la direction dominante', () => {
    const p = new PadState();
    expect([...p.read([pad([], [0.4, 0])])]).toEqual([]);
    expect([...p.read([pad([], [0.7, 0])])]).toEqual(['right']);
    expect([...p.read([pad([], [0.4, 0])])]).toEqual(['right']); // encore tenu sous le seuil d’appui
    expect([...p.read([pad([], [0.2, 0])])]).toEqual([]);
    expect([...p.read([pad([], [-0.6, -0.9])])]).toEqual(['up']);
  });
  it('deux manettes branchées comptent ensemble ; une manette débranchée est ignorée', () => {
    const p = new PadState();
    const off = { ...pad(['b']), connected: false };
    expect([...p.read([null, pad(['a']), off, pad(['x'])])].sort()).toEqual(['a', 'x']);
  });
  it('tout relâcher', () => {
    const p = new PadState();
    p.update(p.read([pad(['up', 'a'])]), 0.016);
    expect(keys(p.releaseAll()).sort()).toEqual(['up:a', 'up:up']);
  });
  it('chaque bouton a sa touche ; B et Start valent Échap, A vaut Espace', () => {
    expect(PAD_TO_KEY.a.code).toBe('Space');
    expect(PAD_TO_KEY.b.code).toBe('Escape');
    expect(PAD_TO_KEY.start.code).toBe('Escape');
    expect(PAD_TO_KEY.y.code).toBe('KeyM');
  });
});

describe('manette : voisin à l’écran', () => {
  const at = (x: number, y: number): HTMLElement => {
    const el = document.createElement('button');
    el.getBoundingClientRect = () => ({ left: x, top: y, width: 40, height: 40, right: x + 40, bottom: y + 40, x, y, toJSON: () => ({}) }) as DOMRect;
    return el;
  };
  it('choisit le plus proche dans la direction, sinon boucle dans l’ordre', () => {
    const a = at(0, 0);
    const b = at(100, 0);
    const c = at(0, 100);
    const d = at(100, 100);
    const list = [a, b, c, d];
    expect(neighbour(list, a, 'right')).toBe(b);
    expect(neighbour(list, a, 'down')).toBe(c);
    expect(neighbour(list, d, 'up')).toBe(b);
    expect(neighbour(list, d, 'left')).toBe(c);
    expect(neighbour(list, a, 'up')).toBe(d); // rien au-dessus : le précédent (boucle)
    expect(neighbour(list, null, 'down')).toBe(a);
    expect(neighbour([], null, 'down')).toBeNull();
  });
});

describe('manette dans la page', () => {
  let pads: PadLike[] = [];
  let ui: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = '';
    ui = document.createElement('div');
    ui.id = 'ui';
    document.body.append(ui);
    pads = [];
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
  });
  afterEach(() => vi.restoreAllMocks());
  const press = async (gi: GamepadInput, k: string): Promise<void> => {
    pads = [pad([k])];
    gi.poll(0.016);
    pads = [pad([])];
    gi.poll(0.016);
    await Promise.resolve();
  };

  it('menu : la croix déplace le focus, A active comme un clic', async () => {
    const hits: string[] = [];
    for (const n of ['un', 'deux', 'trois']) {
      const b = document.createElement('button');
      b.textContent = n;
      b.onclick = () => hits.push(n);
      ui.append(b);
    }
    const gi = new GamepadInput(() => false);
    await press(gi, 'a'); // rien n’a le focus : le premier contrôle le prend
    expect(document.activeElement?.textContent).toBe('un');
    expect(hits).toEqual([]);
    await press(gi, 'down');
    await press(gi, 'down');
    expect(document.activeElement?.textContent).toBe('trois');
    await press(gi, 'a');
    expect(hits).toEqual(['trois']);
    await press(gi, 'up');
    expect(document.activeElement?.textContent).toBe('deux');
  });

  it('exploration : la croix et A passent au jeu comme les touches, sans déplacer le focus', () => {
    const acts: Action[] = [];
    const btn = document.createElement('button');
    ui.append(btn);
    btn.focus();
    const input = new Input((a) => acts.push(a), window, () => true);
    for (const k of ['up', 'left', 'a', 'y', 'x', 'lb', 'rb', 'back', 'start']) {
      pads = [pad([k])];
      input.tick(0.016, true);
      pads = [pad([])];
      input.tick(0.016, true);
    }
    expect(acts).toEqual(['fwd', 'turnL', 'use', 'map', 'oil', 'left', 'right', 'party', 'menu']);
    expect(document.activeElement).toBe(btn);
  });

  it('direction tenue en exploration : l’équipe continue d’avancer, puis s’arrête au relâchement', () => {
    const acts: Action[] = [];
    const input = new Input((a) => acts.push(a), window, () => true);
    pads = [pad(['up'])];
    for (let i = 0; i < 40; i++) input.tick(0.025, true); // 1 s tenue
    const n = acts.length;
    expect(n).toBeGreaterThanOrEqual(4);
    expect(acts.every((a) => a === 'fwd')).toBe(true);
    pads = [pad([])];
    for (let i = 0; i < 40; i++) input.tick(0.025, true);
    expect(acts.length).toBe(n);
  });

  it('fenêtre : B la ferme (Échap), la croix reste dedans', async () => {
    const outside = document.createElement('button');
    ui.append(outside);
    outside.focus();
    const m = modal(ui, 'Essai', {});
    const a = document.createElement('button');
    const b = document.createElement('button');
    m.body.append(a, b);
    await Promise.resolve();
    const gi = new GamepadInput(() => false);
    for (let i = 0; i < 5; i++) {
      await press(gi, 'down');
      expect(ui.querySelector('[role=dialog]')?.contains(document.activeElement)).toBe(true);
    }
    await press(gi, 'b');
    expect(layerCount()).toBe(0);
    expect(document.activeElement).toBe(outside);
  });

  it('récit : A avance d’une page, comme Entrée', async () => {
    let done = false;
    storyScreen(ui, 'intro', () => (done = true));
    await Promise.resolve();
    const gi = new GamepadInput(() => false);
    for (let i = 0; i < 12 && !done; i++) await press(gi, 'a');
    expect(done).toBe(true);
  });

  it('options : gauche et droite règlent un curseur ou une liste, haut et bas changent de ligne', async () => {
    let last = { ...DEFAULT_SETTINGS };
    optionsModal(ui, { ...DEFAULT_SETTINGS }, (st) => (last = { ...st }));
    await Promise.resolve();
    const gi = new GamepadInput(() => false);
    const dlg = ui.querySelector('[role=dialog]') as HTMLElement;
    const sel = dlg.querySelector('select') as HTMLSelectElement;
    sel.focus();
    const before = sel.selectedIndex;
    await press(gi, before > 0 ? 'left' : 'right');
    expect(sel.selectedIndex).not.toBe(before);
    expect(last.quality).toBe(sel.value);
    const range = dlg.querySelector('input[type=range]') as HTMLInputElement;
    range.focus();
    const v = Number(range.value);
    await press(gi, v > Number(range.min) ? 'left' : 'right');
    expect(Number(range.value)).not.toBe(v);
    await press(gi, 'down');
    expect(document.activeElement).not.toBe(range);
    expect(dlg.contains(document.activeElement)).toBe(true);
  });
});
