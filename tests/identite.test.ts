// @vitest-environment jsdom
/**
 * Identité « gravure noire et une seule flamme » : palette de la planche, police gothique
 * embarquée, verbe du jeu, cibles tactiles, contrastes hors du halo, halo bon marché et fixe
 * en mouvement réduit.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore, writeSlot } from '../src/core/save';
import { Halo, haloRepos } from '../src/ui/halo';
import { lueurLevel } from '../src/ui/hud';
import { titleScreen, VERBE } from '../src/ui/screens';
import { game } from './helpers';
import { contrast, hex, type Rgb } from './support/vision';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const THEME = 'src/ui/theme/';
const themeFiles = readdirSync(join(ROOT, THEME)).filter((f) => f.endsWith('.css'));
const theme = Object.fromEntries(themeFiles.map((f) => [f, read(THEME + f)]));
const styles = read('src/ui/styles.css');

/** Valeur d’une variable CSS de styles.css. */
const token = (name: string): string => {
  const m = new RegExp(`--${name}:\\s*([^;]+);`).exec(styles);
  if (!m?.[1]) throw new Error(`variable --${name} introuvable`);
  return m[1].trim();
};
/** Couleur `rgba(r, g, b, a)` posée sur un fond opaque. */
const over = (fg: Rgb, a: number, bg: Rgb): Rgb => fg.map((v, i) => Math.round(v * a + (bg[i] as number) * (1 - a))) as Rgb;
const rgba = (s: string): [Rgb, number] => {
  const m = /rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/.exec(s);
  if (!m) throw new Error(`rgba illisible : ${s}`);
  return [[Number(m[1]), Number(m[2]), Number(m[3])], Number(m[4])];
};

describe('palette de la planche', () => {
  it('quatre couleurs : noir d’encre, os, flamme, cendre', () => {
    expect([token('noir'), token('os'), token('flamme'), token('cendre')].map((c) => c.toLowerCase())).toEqual(['#0c0b0a', '#e6dfcf', '#f08a24', '#5a5248']);
  });
  it('plus aucun or ni arrondi : les anciens jetons pointent vers l’os, les coins sont vifs', () => {
    expect(token('gold')).toBe('#e6dfcf');
    expect(token('gold-hi')).toBe('#e6dfcf');
    expect(token('r')).toBe('0px');
    for (const [f, css] of Object.entries(theme)) expect(css, f).not.toMatch(/#f2b45a|#ffd98f/i);
  });
});

describe('hors du halo, tout reste lisible', () => {
  const noir = hex(token('noir'));
  // le noir le plus profond que pose le halo hors de sa lumière
  const halo = theme['halo.css'] as string;
  const ombre = Math.max(...[...halo.matchAll(/rgba\(12, 11, 10, ([\d.]+)\)/g)].map((m) => Number(m[1])));
  const sousOmbre = (c: Rgb): Rgb => over(c, 1 - ombre, noir);

  it('le halo n’éteint jamais plus de 15 %', () => {
    expect(ombre).toBeGreaterThan(0);
    expect(ombre).toBeLessThanOrEqual(0.15);
  });
  it('trait d’os atténué des commandes : 3:1 au moins, même dans l’ombre du halo', () => {
    const [c, a] = rgba(token('line'));
    expect(contrast(sousOmbre(over(c, a, noir)), noir)).toBeGreaterThanOrEqual(3);
  });
  it('textes : 4,5:1 au moins, même dans l’ombre du halo', () => {
    for (const t of ['text', 'text-dim', 'text-faint']) expect(contrast(sousOmbre(hex(token(t))), noir), `--${t}`).toBeGreaterThanOrEqual(4.5);
  });
  it('dans le Puits, la lanterne basse pâlit les traits sans passer sous 3:1', () => {
    const puits = theme['puits.css'] as string;
    const traits = [...puits.matchAll(/--trait:\s*(rgba\([^)]+\))/g)].map((m) => m[1] as string);
    expect(traits.length).toBeGreaterThanOrEqual(4);
    for (const t of traits) {
      const [c, a] = rgba(t);
      expect(contrast(over(c, a, noir), noir), t).toBeGreaterThanOrEqual(3);
    }
  });
  it('paliers de lueur du HUD', () => {
    expect([1, 0.5, 0.3, 0.18, 0.1, 0].map(lueurLevel)).toEqual([3, 3, 2, 2, 1, 0]);
  });
});

describe('lettrage', () => {
  it('UnifrakturCook embarquée avec sa licence OFL, sans aucun appel réseau', () => {
    const police = theme['police.css'] as string;
    const url = /url\('([^']+)'\)/.exec(police)?.[1] as string;
    expect(url).toMatch(/unifrakturcook.*\.woff2$/);
    expect(existsSync(join(ROOT, THEME, url))).toBe(true);
    expect(read('src/assets/fonts/UnifrakturCook-OFL.txt')).toContain('SIL Open Font License');
    for (const [f, css] of Object.entries(theme)) expect(css.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''), f).not.toMatch(/https?:\/\//);
  });
  it('le gothique est réservé aux grands intitulés : jamais sous 22 px', () => {
    // chaque règle qui pose la police gothique avec une taille fixe la garde à 1,35 rem au moins
    for (const [f, css] of Object.entries(theme))
      for (const m of css.matchAll(/\{([^}]*font-gothique[^}]*)\}/g)) {
        const size = /font-size:\s*([\d.]+)rem/.exec(m[1] as string)?.[1];
        if (size) expect(Number(size), `${f} : ${m[1]?.trim().slice(0, 60)}`).toBeGreaterThanOrEqual(1.35);
      }
  });
});

describe('le verbe et la lanterne allumée', () => {
  it('« Allumer » pour un nouveau joueur, « Rallumer » quand une partie attend', () => {
    const hd = { continue: vi.fn(), play: vi.fn(), newGame: vi.fn(), options: vi.fn() };
    const neuf = titleScreen(memoryStore(), 0, hd);
    expect(neuf.querySelector('.btn.primary')?.textContent).toBe(VERBE.nouveau);
    expect(VERBE.nouveau).toBe('Allumer');
    const st = memoryStore();
    writeSlot(st, 0, game());
    const repris = titleScreen(st, 0, hd);
    expect(repris.querySelector('.btn.primary')?.textContent).toBe('Rallumer');
    expect(repris.textContent).not.toMatch(/\bJouer\b/);
  });
  it('la lanterne allumée porte la flamme où se pose le halo, et elle seule', () => {
    const el = titleScreen(memoryStore(), 0, { continue: vi.fn(), play: vi.fn(), newGame: vi.fn(), options: vi.fn() });
    const flammes = el.querySelectorAll('[data-halo]');
    expect(flammes).toHaveLength(1);
    expect(flammes[0]?.classList.contains('primary')).toBe(true);
    // la planche gravée est un décor : elle ne prend aucun toucher
    expect(el.querySelector('.planche')?.getAttribute('aria-hidden')).toBe('true');
    expect(theme['titre.css']).toMatch(/\.planche \{[^}]*pointer-events: none/);
  });
  it('cibles tactiles : 48 px au moins pour les légendes du titre, 64 px pour la lanterne', () => {
    const titre = theme['titre.css'] as string;
    expect(/\.title-screen \.menu \.btn\.cta \{[^}]*min-height: (\d+)px/.exec(titre)?.[1]).toBe('64');
    expect(Number(/\.title-screen \.menu \.menu-more \.btn \{[^}]*min-height: (\d+)px/.exec(titre)?.[1])).toBeGreaterThanOrEqual(48);
    expect(Number(/\.place \{[^}]*min-height: (\d+)px/.exec(theme['morne.css'] as string)?.[1])).toBeGreaterThanOrEqual(48);
  });
});

describe('mouvement : la flamme vacille, et rien ne bouge en mouvement réduit', () => {
  it('chaque feuille animée a son bloc prefers-reduced-motion', () => {
    for (const [f, css] of Object.entries(theme)) if (/animation:\s*[a-z-]+ [\d.]+s/.test(css)) expect(css, f).toMatch(/prefers-reduced-motion: reduce/);
  });
  it('animations sur transform et opacité seulement, sans filtre, masque ni découpe', () => {
    for (const [f, css] of Object.entries(theme)) {
      for (const k of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)) expect(k[1], `${f}`).not.toMatch(/filter|mask|clip-path|left|top|width|height|background/);
      expect(css, f).not.toMatch(/backdrop-filter:(?!\s*none)|mix-blend-mode|clip-path/);
    }
  });
});

describe('le halo', () => {
  /** Centre du halo, tel que posé dans ses variables CSS. */
  const at = (h: Halo): string => `${h.el.style.getPropertyValue('--hx')} ${h.el.style.getPropertyValue('--hy')}`;
  let rm = false;
  beforeEach(() => {
    document.body.innerHTML = '';
    delete document.body.dataset.screen;
    rm = false;
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') && rm, media: q }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('se pose sur la flamme de l’écran, sinon un peu au-dessus du centre', () => {
    expect(haloRepos({ left: 20, top: 600, width: 300, height: 60 }, 360, 800)).toEqual({ x: 170, y: 630 });
    expect(haloRepos(null, 360, 800)).toEqual({ x: 180, y: 360 });
  });
  it('un seul calque décoratif, fixe, sans animation, déplacé par deux variables, qui ne prend aucun toucher', () => {
    const css = theme['halo.css'] as string;
    expect(css).toMatch(/\.halo \{[^}]*position: fixed/);
    expect(css).toMatch(/\.halo \{[^}]*pointer-events: none/);
    expect(css).not.toMatch(/filter|mask/);
    // rien ne repeint le halo entre deux touchers : ni animation, ni transition, ni ombre géante
    expect(css).not.toMatch(/(animation|transition|box-shadow|will-change):/);
    const halo = new Halo(document, window);
    expect(document.querySelectorAll('.halo')).toHaveLength(1);
    expect(halo.el.getAttribute('aria-hidden')).toBe('true');
    halo.moveTo(100.4, 250.6);
    expect(at(halo)).toBe('100px 251px');
    halo.dispose();
    expect(document.querySelector('.halo')).toBeNull();
  });
  it('suit la souris ; au doigt, vient où l’on touche', () => {
    const halo = new Halo(document, window);
    window.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'mouse', clientX: 40, clientY: 50 }));
    expect(at(halo)).toBe('40px 50px');
    window.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'touch', clientX: 90, clientY: 90 }));
    expect(at(halo)).toBe('40px 50px');
    window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch', clientX: 90, clientY: 90 }));
    expect(at(halo)).toBe('90px 90px');
    halo.dispose();
  });
  it('reste posé en mouvement réduit, et s’efface dans le Puits et au combat', () => {
    rm = true;
    const halo = new Halo(document, window);
    const avant = at(halo);
    window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch', clientX: 5, clientY: 5 }));
    expect(at(halo)).toBe(avant);
    document.body.dataset.screen = 'dungeon';
    expect(halo.actif).toBe(false);
    document.body.dataset.screen = 'town';
    expect(halo.actif).toBe(true);
    halo.dispose();
  });
});

describe('vie et ferveur se distinguent par la forme', () => {
  it('vie pleine, ferveur hachurée', () => {
    const puits = theme['puits.css'] as string;
    expect(/\.bar2\.hp i \{[^}]*background:\s*var\(--os\)/.test(puits)).toBe(true);
    expect(/\.bar2\.mp i \{[^}]*repeating-linear-gradient/.test(puits)).toBe(true);
  });
});
