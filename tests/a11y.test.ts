// @vitest-environment jsdom
/**
 * Accessibilité clavier dans un vrai DOM : fenêtres (rôle, focus, piège Tab,
 * Échap sur la seule fenêtre du dessus, fermeture unique), écouteurs retirés
 * quelle que soit la façon de fermer, touches natives rendues au navigateur
 * hors exploration, cartes et étiquettes activables au clavier.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { modal } from '../src/ui/dom';
import { focusables, keepFocus, layerCount, pressable, pushLayer, trapTab } from '../src/ui/focus';
import { TownUi } from '../src/ui/townUi';
import { openParty } from '../src/ui/partyUi';
import { chestCard, mapModal, noteCard, optionsModal, pauseMenu, resultsCard, storyScreen } from '../src/ui/menus';
import { heroCard, cardDataOf } from '../src/ui/heroCard';
import { Input, NATIVE_KEYS, type Action } from '../src/game/input';
import { DEFAULT_SETTINGS } from '../src/game/settings';
import type { BattleOutcome } from '../src/core/battleFlow';
import { descendTo } from '../src/core/explore';
import { game } from './helpers';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
if (!Element.prototype.animate) Element.prototype.animate = (() => ({ cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate'];

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '';
  root = document.createElement('div');
  document.body.append(root);
});

const tick = (): Promise<void> => new Promise((r) => queueMicrotask(r));
const press = (code: string, key = code, opts: KeyboardEventInit = {}): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true, ...opts });
  (document.activeElement ?? document.body).dispatchEvent(e);
  return e;
};
const win = (o: Partial<BattleOutcome> = {}): BattleOutcome => ({ result: 'win', xp: 10, gold: 5, shards: 0, items: [], levelUps: [], wick: 0, ending: false, ...o }) as BattleOutcome;

describe('fenêtres modales', () => {
  it('rôle dialog, titre annoncé, focus sur le premier contrôle (pas la croix)', async () => {
    const opener = document.createElement('button');
    root.append(opener);
    opener.focus();
    const m = modal(root, 'Essai');
    const a = document.createElement('button');
    a.textContent = 'A';
    m.body.append(a);
    await tick();
    const box = root.querySelector('[role=dialog]');
    expect(box?.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(box?.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Essai');
    expect(document.activeElement).toBe(a);
    m.close();
    expect(document.activeElement).toBe(opener);
  });

  it('Tab et Maj+Tab bouclent dans la fenêtre', async () => {
    const m = modal(root, 'Piège');
    const [a, b] = ['A', 'B'].map((t) => Object.assign(document.createElement('button'), { textContent: t }));
    m.body.append(a as HTMLElement, b as HTMLElement);
    await tick();
    expect(document.activeElement).toBe(a);
    press('Tab', 'Tab');
    expect(document.activeElement).toBe(b);
    press('Tab', 'Tab');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Fermer');
    press('Tab', 'Tab');
    expect(document.activeElement).toBe(a);
    press('Tab', 'Tab', { shiftKey: true });
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Fermer');
  });

  it('Échap ne ferme que la fenêtre du dessus', () => {
    const c1 = vi.fn();
    const c2 = vi.fn();
    modal(root, 'Dessous', { onClose: c1 });
    modal(root, 'Dessus', { onClose: c2 });
    press('Escape', 'Escape');
    expect(c2).toHaveBeenCalledTimes(1);
    expect(c1).not.toHaveBeenCalled();
    expect(root.querySelectorAll('.overlay')).toHaveLength(1);
    press('Escape', 'Escape');
    expect(c1).toHaveBeenCalledTimes(1);
    expect(layerCount()).toBe(0);
  });

  it('fermer deux fois n’appelle onClose qu’une fois', () => {
    const c = vi.fn();
    const m = modal(root, 'Une fois', { onClose: c });
    m.close();
    m.close();
    (root.querySelector('.x') as HTMLButtonElement | null)?.click();
    expect(c).toHaveBeenCalledTimes(1);
  });

  it('les touches du jeu ne passent pas sous une fenêtre', () => {
    const seen = vi.fn();
    window.addEventListener('keydown', seen);
    modal(root, 'Bloque');
    press('KeyW', 'w');
    expect(seen).not.toHaveBeenCalled();
    press('Escape', 'Escape');
    press('KeyW', 'w');
    expect(seen).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', seen);
  });

  it('une fenêtre retirée du DOM sans être fermée ne garde pas le clavier', () => {
    modal(root, 'Fantôme');
    root.innerHTML = '';
    const seen = vi.fn();
    window.addEventListener('keydown', seen);
    press('KeyM', 'm');
    expect(seen).toHaveBeenCalledTimes(1);
    expect(layerCount()).toBe(0);
    window.removeEventListener('keydown', seen);
  });
});

describe('écouteurs retirés à la fermeture (bug : Entrée refermait une fenêtre déjà fermée)', () => {
  it('victoire fermée par Échap : Entrée plus tard ne rappelle pas onClose', async () => {
    const s = game();
    const done = vi.fn();
    resultsCard(root, s, win(), done);
    await tick();
    expect(document.activeElement?.getAttribute('data-btn')).toBe('results-ok');
    press('Escape', 'Escape');
    expect(done).toHaveBeenCalledTimes(1);
    press('Enter', 'Enter');
    press('Space', ' ');
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('défaite fermée par la croix : le retour à Morne n’est pas relancé par Espace', () => {
    const s = game();
    const goTown = vi.fn();
    resultsCard(root, s, win({ result: 'lose', gold: -20 }), goTown);
    (root.querySelector('.x') as HTMLButtonElement).click();
    press('Space', ' ');
    expect(goTown).toHaveBeenCalledTimes(1);
  });

  it('coffre : Entrée prend, une seule fois', () => {
    const next = vi.fn();
    chestCard(root, [], 12, 0, next);
    press('Enter', 'Enter');
    press('Enter', 'Enter');
    expect(next).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.overlay')).toBeNull();
  });

  it('carte fermée par Échap : la touche M suivante n’est plus avalée', () => {
    const s = game();
    descendTo(s, { floor: 1, x: -1, y: -1 });
    const closed = vi.fn();
    mapModal(root, s, closed);
    expect(root.querySelector('.map-canvas')).not.toBeNull();
    press('Escape', 'Escape');
    const seen = vi.fn();
    window.addEventListener('keydown', seen);
    press('KeyM', 'm');
    expect(seen).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', seen);
  });

  it('carte : M et Tab la referment', () => {
    const s = game();
    descendTo(s, { floor: 1, x: -1, y: -1 });
    mapModal(root, s, () => {});
    press('KeyM', 'm');
    expect(root.querySelector('.overlay')).toBeNull();
    mapModal(root, s, () => {});
    press('Tab', 'Tab');
    expect(root.querySelector('.overlay')).toBeNull();
  });

  it('note : Entrée ferme, focus sur Continuer, puis plus rien n’écoute', async () => {
    const done = vi.fn();
    noteCard(root, 'Note', 'Texte', done);
    await tick();
    expect(document.activeElement?.getAttribute('data-btn')).toBe('note-ok');
    press('Enter', 'Enter');
    press('Enter', 'Enter');
    expect(done).toHaveBeenCalledTimes(1);
    expect(layerCount()).toBe(0);
  });

  it('prologue : Échap saute à la fin, une seule fois', () => {
    const done = vi.fn();
    storyScreen(root, 'intro', done);
    press('Escape', 'Escape');
    press('Escape', 'Escape');
    expect(done).toHaveBeenCalledTimes(1);
    expect(layerCount()).toBe(0);
  });

  it('menu puis options : Échap ferme les options seulement', () => {
    const s = game();
    pauseMenu(root, s, { save: () => {}, options: () => optionsModal(root, { ...DEFAULT_SETTINGS }, () => {}), quit: () => {}, close: () => {} });
    const opt = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Options') as HTMLButtonElement;
    opt.click();
    expect(root.querySelector('.opts')).not.toBeNull();
    press('Escape', 'Escape');
    expect(root.querySelectorAll('.overlay')).toHaveLength(0);
  });
});

describe('aides clavier', () => {
  it('focusables ignore les boutons désactivés et cachés', () => {
    root.innerHTML = '<button>a</button><button disabled>b</button><div hidden><button>c</button></div><div role="button" tabindex="0">d</div><span tabindex="-1">e</span>';
    expect(focusables(root).map((x) => x.textContent)).toEqual(['a', 'd']);
  });

  it('trapTab sans contrôle : la touche est quand même retenue', () => {
    const e = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    expect(trapTab(root, e)).toBe(true);
    expect(e.defaultPrevented).toBe(true);
    expect(trapTab(root, new KeyboardEvent('keydown', { key: 'a' }))).toBe(false);
  });

  it('calque sans contrôle : le focus va sur le calque lui-même', async () => {
    const el = document.createElement('div');
    root.append(el);
    const pop = pushLayer(el, () => {});
    await tick();
    expect(document.activeElement).toBe(el);
    pop();
    pop();
    expect(layerCount()).toBe(0);
  });

  it('pressable : Entrée et Espace activent, rôle et nom annoncés', () => {
    const act = vi.fn();
    const el = pressable(document.createElement('div'), 'Rat', act);
    root.append(el);
    el.focus();
    press('Enter', 'Enter');
    press('Space', ' ');
    press('KeyA', 'a');
    expect(act).toHaveBeenCalledTimes(2);
    expect(el.getAttribute('role')).toBe('button');
    expect(el.getAttribute('aria-label')).toBe('Rat');
  });

  it('carte de héros cliquable : atteignable au clavier, PV annoncés', () => {
    const s = game();
    const hero = s.party[0];
    if (!hero) throw new Error('pas de héros');
    const onClick = vi.fn();
    const card = heroCard(cardDataOf(hero), onClick);
    root.append(card);
    expect(card.tabIndex).toBe(0);
    expect(card.getAttribute('aria-label')).toContain(hero.name);
    expect(card.getAttribute('aria-label')).toContain('PV');
    card.focus();
    press('Enter', 'Enter');
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(heroCard(cardDataOf(hero)).getAttribute('role')).toBeNull();
  });
});

describe('reconstruction sans perdre le clavier', () => {
  it('keepFocus retrouve le contrôle au même rang', () => {
    root.innerHTML = '<button>a</button><button>b</button><button>c</button>';
    (root.children[1] as HTMLElement).focus();
    keepFocus(root, () => (root.innerHTML = '<button>x</button><button>y</button><button>z</button>'));
    expect(document.activeElement?.textContent).toBe('y');
    (root.children[2] as HTMLElement).focus();
    keepFocus(root, () => (root.innerHTML = '<button>seul</button>'));
    expect(document.activeElement?.textContent).toBe('seul');
  });

  it('Morne : choisir un lieu au clavier garde le focus sur la liste des lieux', () => {
    const s = game();
    const t = new TownUi(s, { descend: () => {}, party: () => {}, menu: () => {}, save: () => {} });
    root.append(t.el);
    const forge = t.el.querySelector('[data-place=forge]') as HTMLButtonElement;
    forge.focus();
    forge.click();
    expect(document.activeElement?.getAttribute('data-place')).toBe('forge');
    expect(t.el.querySelector('[data-place=forge]')?.classList.contains('on')).toBe(true);
  });

  it('fiche d’équipe : changer d’onglet garde le focus sur l’onglet', async () => {
    const s = game();
    openParty(root, s, 0);
    await tick();
    const tab = [...root.querySelectorAll('.tab')].find((b) => b.textContent === 'Objets') as HTMLButtonElement;
    tab.focus();
    tab.click();
    expect(document.activeElement?.textContent).toBe('Objets');
    expect(document.activeElement?.classList.contains('on')).toBe(true);
  });
});

describe('touches natives et exploration', () => {
  const setup = (exploring: boolean) => {
    const acts: Action[] = [];
    const input = new Input((a) => acts.push(a), new EventTarget(), () => exploring);
    return { acts, input };
  };
  const down = (code: string, key = code): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true });
    window.dispatchEvent(e);
    return e;
  };

  it('hors exploration, Tab, Espace et Entrée gardent leur rôle (avant : Tab ne bougeait jamais le focus)', () => {
    const { acts } = setup(false);
    for (const code of NATIVE_KEYS) {
      const e = down(code);
      expect(e.defaultPrevented).toBe(false);
    }
    expect(acts).toEqual([]);
    down('KeyI', 'i');
    expect(acts).toEqual(['party']);
  });

  it('en exploration, Tab ouvre la carte et Espace fouille, sans effet natif', () => {
    const { acts } = setup(true);
    const t = down('Tab');
    const sp = down('Space', ' ');
    expect(t.defaultPrevented && sp.defaultPrevented).toBe(true);
    expect(acts.slice(-2)).toEqual(['map', 'use']);
  });
});
