// @vitest-environment jsdom
/**
 * Interfaces DOM (Morne, menus, fiche d’équipe) montées dans un vrai DOM :
 * on clique comme le joueur et on vérifie l’état de la partie et l’affichage.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TownUi, type TownHandlers } from '../src/ui/townUi';
import { merchantModal, noteCard, optionsModal, pauseMenu, storyScreen } from '../src/ui/menus';
import { openParty } from '../src/ui/partyUi';
import { DEFAULT_SETTINGS, type Settings } from '../src/game/settings';
import { derive } from '../src/core/heroes';
import { canEquip, plainItem } from '../src/core/items';
import { lootItem, newUid } from '../src/core/state';
import { waypoints } from '../src/core/town';
import type { GameState } from '../src/core/types';
import { game } from './helpers';

// jsdom n’a pas de canvas 2D : les fonds peints sont simplement omis
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
if (!Element.prototype.animate) Element.prototype.animate = (() => ({ cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate'];

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '';
  root = document.createElement('div');
  document.body.append(root);
});

const buttons = (el: ParentNode, text: string | RegExp): HTMLButtonElement[] =>
  [...el.querySelectorAll('button')].filter((b) => (typeof text === 'string' ? b.textContent?.trim() === text : text.test(b.textContent ?? '')));
const button = (el: ParentNode, text: string | RegExp): HTMLButtonElement => {
  const b = buttons(el, text)[0];
  if (!b) throw new Error(`Bouton introuvable : ${text}`);
  return b;
};
const key = (code: string, k = code): void => {
  document.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true }));
};

function town(s: GameState) {
  const hd = { descend: vi.fn<TownHandlers['descend']>(), party: vi.fn(), menu: vi.fn(), save: vi.fn() };
  const ui = new TownUi(s, hd);
  root.append(ui.el);
  return { ui, hd, el: ui.el };
}

describe('Morne (TownUi)', () => {
  it('affiche les sept lieux, l’or et les mèches ; un clic change de lieu', () => {
    const s = game(1);
    const { el } = town(s);
    expect(el.querySelectorAll('[data-place]').length).toBe(7);
    expect(el.querySelector('[data-gold]')?.textContent).toBe('120');
    expect(el.textContent).toContain('0/4');
    expect(el.querySelector('[data-place=puits]')?.classList.contains('on')).toBe(true);
    (el.querySelector('[data-place=forge]') as HTMLElement).click();
    expect(el.querySelector('[data-place=forge]')?.classList.contains('on')).toBe(true);
    expect(el.querySelector('[data-place=puits]')?.classList.contains('on')).toBe(false);
    expect(el.querySelector('.place-view h2')?.textContent).toBe('Forge de Harmond');
  });

  it('le Puits propose un bouton par point de descente et transmet le bon', () => {
    const s = game(2);
    const { el, hd } = town(s);
    const wps = waypoints(s);
    const btns = el.querySelectorAll<HTMLButtonElement>('[data-floor]');
    expect(btns.length).toBe(wps.length);
    btns[0]?.click();
    expect(hd.descend).toHaveBeenCalledTimes(1);
    expect(hd.descend.mock.calls[0]?.[0]).toEqual(wps[wps.length - 1]);
  });

  it('le Puits prévient quand un héros est tombé', () => {
    const s = game(3);
    (s.party[1] as GameState['party'][number]).hp = 0;
    const { el } = town(s);
    expect(el.textContent).toContain('est tombé');
  });

  it('apothicaire : acheter ×1 et ×5 débite l’or, remplit le sac et met l’en-tête à jour', () => {
    const s = game(4);
    const { ui, el } = town(s);
    ui.open('apothicaire');
    const soin = s.consumables.soin;
    (el.querySelector('[data-buy=soin]') as HTMLButtonElement).click();
    expect(s.consumables.soin).toBe(soin + 1);
    expect(s.gold).toBe(90);
    expect(el.querySelector('[data-gold]')?.textContent).toBe('90');
    const row = (el.querySelector('[data-buy=soin]') as HTMLElement).closest('.item') as HTMLElement;
    button(row, '×5').click();
    expect(s.consumables.soin).toBe(soin + 1);
    expect(s.gold).toBe(90);
    s.gold = 1000;
    ui.render();
    button((el.querySelector('[data-buy=soin]') as HTMLElement).closest('.item') as HTMLElement, '×5').click();
    expect(s.consumables.soin).toBe(soin + 6);
    expect(s.gold).toBe(850);
  });

  it('apothicaire : les boutons trop chers sont désactivés', () => {
    const s = game(5);
    s.gold = 35;
    const { ui, el } = town(s);
    ui.open('apothicaire');
    expect((el.querySelector('[data-buy=soin]') as HTMLButtonElement).disabled).toBe(false);
    expect((el.querySelector('[data-buy=braise]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('forge : acheter, revendre, et vendre en lot ce qui n’améliore personne', () => {
    const s = game(6);
    s.gold = 100000;
    for (let i = 0; i < 3; i++) s.shop.push(lootItem(s, 1));
    const { ui, el } = town(s);
    ui.open('forge');
    const first = s.shop[0];
    buttons(el, 'Acheter').filter((b) => b.classList.contains('small'))[0]?.click();
    expect(s.bag.map((x) => x.uid)).toContain(first?.uid);
    expect(s.shop.length).toBe(2);
    button(el, 'Vendre').click();
    // deux objets de départ inutiles (niveau 1, déjà portés en mieux)
    s.bag.push(plainItem(newUid(s), 'robe', 1), plainItem(newUid(s), 'robe', 1));
    ui.render();
    const before = s.gold;
    const bulk = buttons(el, /Vendre tout ce qui n’améliore personne/)[0];
    expect(bulk).toBeDefined();
    bulk?.click();
    expect(s.gold).toBeGreaterThan(before);
    expect(s.bag.some((it) => it.base === 'robe')).toBe(false);
  });

  it('forge : affûter améliore la pièce portée', () => {
    const s = game(7);
    s.gold = 100000;
    const { ui, el } = town(s);
    ui.open('forge');
    button(el, 'Affûter').click();
    const weapon = s.party[0]?.equip.arme;
    buttons(el, 'Affûter').filter((b) => b.classList.contains('small'))[0]?.click();
    expect(weapon?.plus).toBe(1);
  });

  it('chapelle : relever un héros tombé coûte de l’or et rend ses PV', () => {
    const s = game(8);
    const hero = s.party[2] as GameState['party'][number];
    hero.hp = 0;
    s.gold = 5000;
    const { ui, el } = town(s);
    ui.open('temple');
    button(el, 'Relever').click();
    expect(hero.hp).toBe(derive(hero).maxHp);
    expect(s.gold).toBeLessThan(5000);
    expect(el.textContent).toContain('Tous vos compagnons tiennent debout');
  });

  it('auberge : dormir soigne, le journal sauvegarde', () => {
    const s = game(9);
    const hero = s.party[0] as GameState['party'][number];
    hero.hp = 1;
    const { ui, el, hd } = town(s);
    ui.open('auberge');
    button(el, 'Dormir').click();
    expect(hero.hp).toBe(derive(hero).maxHp);
    button(el, 'Sauvegarder').click();
    expect(hd.save).toHaveBeenCalledTimes(1);
  });

  it('lanternier : bloqué sans éclats, puis améliore le réservoir', () => {
    const s = game(10);
    const { ui, el } = town(s);
    ui.open('lanternier');
    expect(buttons(el, 'Améliorer').every((b) => b.disabled)).toBe(true);
    s.gold = 100000;
    s.shards = 50;
    ui.render();
    buttons(el, 'Améliorer')[0]?.click();
    expect(s.lantern.capLvl).toBe(1);
    expect(el.textContent).toContain('niveau 1/4');
  });

  it('primes : les contrats trop profonds restent cachés', () => {
    const s = game(11);
    const { ui, el } = town(s);
    ui.open('primes');
    expect(el.textContent).toContain('???');
  });

  it('en-tête : Équipe et Menu appellent leurs actions, les cartes héros ouvrent l’équipe', () => {
    const s = game(12);
    const { el, hd } = town(s);
    button(el.querySelector('.town-head') as HTMLElement, 'Équipe').click();
    (el.querySelector('[aria-label=Menu]') as HTMLElement).click();
    expect(hd.party).toHaveBeenCalledTimes(1);
    expect(hd.menu).toHaveBeenCalledTimes(1);
    expect(el.querySelectorAll('.party > *').length).toBe(4);
  });
});

describe('menus', () => {
  it('pause : statistiques, sauvegarde, options, quitter', () => {
    const s = game(20);
    s.stats.playTime = 3725;
    const hd = { save: vi.fn(), options: vi.fn(), quit: vi.fn(), close: vi.fn() };
    pauseMenu(root, s, hd);
    expect(root.textContent).toContain('1 h 02');
    button(root, 'Sauvegarder').click();
    expect(hd.save).toHaveBeenCalledTimes(1);
    button(root, 'Sauvegarder et quitter').click();
    expect(hd.save).toHaveBeenCalledTimes(2);
    expect(hd.quit).toHaveBeenCalledTimes(1);
    expect(hd.close).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.overlay')).toBeNull();
  });

  it('pause : Échap ferme la fenêtre une seule fois', () => {
    const hd = { save: vi.fn(), options: vi.fn(), quit: vi.fn(), close: vi.fn() };
    pauseMenu(root, game(21), hd);
    key('Escape');
    key('Escape');
    expect(hd.close).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.overlay')).toBeNull();
  });

  it('options : chaque réglage est transmis', () => {
    const st: Settings = { ...DEFAULT_SETTINGS };
    const apply = vi.fn();
    optionsModal(root, st, apply);
    const sel = root.querySelector('select') as HTMLSelectElement;
    expect(sel.value).toBe('auto');
    sel.value = 'basse';
    sel.dispatchEvent(new Event('change'));
    expect(apply.mock.calls.at(-1)?.[0].quality).toBe('basse');
    const [sfx] = root.querySelectorAll<HTMLInputElement>('input[type=range]');
    if (!sfx) throw new Error('curseur manquant');
    sfx.value = '0.25';
    sfx.dispatchEvent(new Event('input'));
    expect(apply.mock.calls.at(-1)?.[0].sfx).toBe(0.25);
    const smooth = root.querySelector('input[type=checkbox]') as HTMLInputElement;
    smooth.checked = false;
    smooth.dispatchEvent(new Event('change'));
    expect(apply.mock.calls.at(-1)?.[0].smoothMoves).toBe(false);
  });

  it('note : Entrée ferme, et l’écouteur clavier est retiré', () => {
    const done = vi.fn();
    noteCard(root, 'Carnet', 'ligne 1\nligne 2', done);
    expect(root.querySelectorAll('.note-card p').length).toBe(2);
    key('Enter');
    key('Enter');
    expect(done).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.note-card')).toBeNull();
  });

  it('prologue : quatre pages puis Morne ; Échap saute à la fin', () => {
    const done = vi.fn();
    storyScreen(root, 'intro', done);
    const next = root.querySelector('[data-btn=story-next]') as HTMLButtonElement;
    for (let i = 0; i < 3; i++) next.click();
    expect(next.textContent).toBe('Entrer dans Morne');
    next.click();
    expect(done).toHaveBeenCalledTimes(1);
    const done2 = vi.fn();
    storyScreen(root, 'ending', done2);
    key('Escape');
    expect(done2).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.story')).toBeNull();
  });

  it('marchand : achète plus cher et rachète le butin', () => {
    const s = game(22);
    s.gold = 100;
    s.bag.push(lootItem(s, 1));
    merchantModal(root, s, 'Colporteur', () => {});
    const row = [...root.querySelectorAll('.item')].find((r) => r.textContent?.includes('Fiole de soin')) as HTMLElement;
    const soin = s.consumables.soin;
    button(row, 'Acheter').click();
    expect(s.consumables.soin).toBe(soin + 1);
    expect(s.gold).toBe(100 - Math.round(30 * 1.25));
    button(root, 'Vendre').click();
    expect(s.bag.length).toBe(0);
  });
});

describe('fiche d’équipe (openParty)', () => {
  it('un onglet par héros, changement de héros et de rang', () => {
    const s = game(30);
    openParty(root, s, 1);
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('.tabs .tab')];
    expect(tabs.slice(0, 4).map((t) => t.textContent)).toEqual(s.party.map((p) => p.name));
    expect(tabs[1]?.classList.contains('on')).toBe(true);
    const hero = s.party[1] as GameState['party'][number];
    const other = hero.row === 'front' ? 'Arrière' : 'Avant';
    button(root, other).click();
    expect(hero.row).toBe(other === 'Avant' ? 'front' : 'back');
    (root.querySelectorAll<HTMLButtonElement>('.tabs .tab')[3] as HTMLButtonElement).click();
    expect(root.querySelector('.sheet h3')?.textContent).toBe(s.party[3]?.name);
  });

  it('équiper depuis le sac puis retirer', () => {
    const s = game(31);
    const hero = s.party[0] as GameState['party'][number];
    let it = lootItem(s, 3);
    for (let i = 0; i < 200 && !canEquip(hero, it); i++) it = lootItem(s, 3);
    expect(canEquip(hero, it)).toBe(true);
    s.bag = [it];
    openParty(root, s, 0);
    button(root, 'Équiper').click();
    expect(Object.values(hero.equip).some((x) => x?.uid === it.uid)).toBe(true);
    expect(s.bag.some((x) => x.uid === it.uid)).toBe(false);
    const slot = [...root.querySelectorAll('.slotline')].find((l) => l.textContent?.includes(it.name)) as HTMLElement;
    button(slot, 'Retirer').click();
    expect(s.bag.some((x) => x.uid === it.uid)).toBe(true);
  });

  it('objets : une fiole soigne en ville ; huile et pierre de retour restent au donjon', () => {
    const s = game(32);
    const hero = s.party[0] as GameState['party'][number];
    hero.hp = 1;
    openParty(root, s, 0);
    button(root, 'Objets').click();
    const row = (name: string) => [...root.querySelectorAll('.item')].find((r) => r.textContent?.includes(name)) as HTMLElement;
    button(row('Fiole de soin'), `Sur ${hero.name}`).click();
    expect(hero.hp).toBeGreaterThan(1);
    expect(s.consumables.soin).toBe(4);
    expect(row('Huile de lanterne').querySelector('button')).toBeNull();
    expect(row('Pierre de retour').querySelector('button')).toBeNull();
  });

  it('Échap ferme la fiche et prévient l’appelant', () => {
    const onChange = vi.fn();
    openParty(root, game(33), 0, onChange);
    key('Escape');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.overlay')).toBeNull();
  });
});
