// @vitest-environment jsdom
/** Accueil à un seul bouton d’action, main fantôme, carte de résultat en cascade (grille top 10). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBattle } from '../src/core/combat';
import { descendTo } from '../src/core/explore';
import { memoryStore, writeSlot } from '../src/core/save';
import type { BattleOutcome } from '../src/core/battleFlow';
import { GuideHand } from '../src/ui/guideHand';
import { Hud } from '../src/ui/hud';
import { resultsCard } from '../src/ui/results';
import { titleScreen } from '../src/ui/screens';
import { game } from './helpers';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '';
  root = document.createElement('div');
  document.body.append(root);
});

const handlers = () => ({ continue: vi.fn(), play: vi.fn(), newGame: vi.fn(), options: vi.fn() });

describe('accueil', () => {
  it('nouveau joueur : un seul bouton d’action, « Allumer », qui lance la partie en un toucher', () => {
    const hd = handlers();
    const el = titleScreen(memoryStore(), 0, hd);
    const primary = el.querySelectorAll('.btn.primary');
    expect(primary).toHaveLength(1);
    expect(primary[0]?.textContent).toBe('Allumer');
    (primary[0] as HTMLButtonElement).click();
    expect(hd.play).toHaveBeenCalledTimes(1);
    // la création complète reste là, en bouton discret
    expect(el.querySelector('[data-btn=new]')?.classList.contains('ghost')).toBe(true);
  });

  it('partie en cours : « Rallumer » est le seul bouton d’action', () => {
    const st = memoryStore();
    writeSlot(st, 1, game());
    const hd = handlers();
    const el = titleScreen(st, 1, hd);
    expect([...el.querySelectorAll('.btn.primary')].map((b) => b.textContent)).toEqual(['Rallumer']);
    (el.querySelector('[data-btn=continue]') as HTMLButtonElement).click();
    expect(hd.continue).toHaveBeenCalledWith(1);
    expect(el.querySelector('[data-btn=load]')).not.toBeNull();
  });

  it('affiche la version du jeu (celle de package.json)', async () => {
    const { version } = await import('../package.json');
    expect(titleScreen(memoryStore(), 0, handlers()).querySelector('.version')?.textContent).toBe(`v${version}`);
  });
});

describe('main fantôme', () => {
  it('se pose sur la commande, ne prend aucun toucher, puis s’en va', () => {
    const act = vi.fn();
    const hud = new Hud(act, () => {});
    root.append(hud.el);
    const g = new GuideHand(hud.el);
    g.show('fwd');
    const fwd = hud.el.querySelector('.dpad [data-act=fwd]') as HTMLButtonElement;
    expect(fwd.classList.contains('guide-target')).toBe(true);
    expect(fwd.querySelector('svg.guide-hand')).not.toBeNull();
    expect(hud.el.classList.contains('guiding')).toBe(true);
    expect(hud.el.querySelector('.guide-hint')?.textContent).toContain('avancer');
    fwd.click();
    expect(act).toHaveBeenCalledWith('fwd');
    g.show('turnR');
    expect(fwd.classList.contains('guide-target')).toBe(false);
    expect(hud.el.querySelector('[data-act=turnR] svg.guide-hand')).not.toBeNull();
    g.show(null);
    expect(hud.el.querySelector('.guide-hand, .guide-hint, .guide-veil, .guide-target')).toBeNull();
    expect(hud.el.classList.contains('guiding')).toBe(false);
  });
});

describe('carte de résultat', () => {
  const outcome = (o: Partial<BattleOutcome> = {}): BattleOutcome => ({ result: 'win', xp: 12, gold: 7, shards: 0, items: [], levelUps: [], ...o });

  it('victoire : titre, phrase, gains, puis la prochaine récompense en dernier, toutes les 0,3 s', () => {
    const s = game();
    descendTo(s, { floor: 1, x: -1, y: -1 });
    const b = createBattle(s.party, [{ id: 'rat' }], 'normal');
    b.round = 2;
    resultsCard(root, s, outcome(), () => {}, b);
    const items = [...root.querySelectorAll<HTMLElement>('.cascade')];
    expect(items.map((e) => Number(e.style.getPropertyValue('--i')))).toEqual(items.map((_, i) => i));
    expect(items[0]?.textContent).toBe('1 ennemi vaincu en 2 tours, sans un seul héros à terre.');
    const next = root.querySelector('[data-praise=next]');
    expect(next?.textContent).toMatch(/^Prochain palier/);
    // la récompense à venir est le dernier élément avant le bouton
    expect(items.at(-2)).toBe(next);
    expect(root.querySelector('[data-btn=results-ok]')?.textContent).toBe('Continuer');
  });

  it('défaite : courte, dit pourquoi, et ramène à Morne en un toucher (pas de « Revanche »)', () => {
    const s = game();
    const b = createBattle(s.party, [{ id: 'crabe' }], 'normal');
    const goTown = vi.fn();
    resultsCard(root, s, outcome({ result: 'lose', gold: -20 }), goTown, b);
    expect(root.textContent).toContain('Crabe-lanterne');
    expect(root.textContent).not.toMatch(/Revanche/);
    expect(root.querySelector('[data-praise=next]')).toBeNull();
    const ok = root.querySelector('[data-btn=results-ok]') as HTMLButtonElement;
    expect(ok.textContent).toBe('Retour à Morne');
    ok.click();
    expect(goTown).toHaveBeenCalledTimes(1);
  });
});
