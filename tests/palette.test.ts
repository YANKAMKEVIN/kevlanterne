import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RARITY_MARKS } from '../src/data/items';
import { MARKS } from '../src/ui/mapView';
import { contrast, deltaE, hex, simulate, type Deficiency } from './support/vision';

/** Les couleurs sont lues dans les feuilles de style du jeu : le test suit leurs changements. */
const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8') + readFileSync(new URL('../src/ui/grille.css', import.meta.url), 'utf8');
/** Dernière valeur d’une variable CSS (grille.css, lue après styles.css, l’emporte). */
const token = (name: string): string => {
  const all = [...css.matchAll(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'gi'))];
  const v = all.at(-1)?.[1];
  if (!v) throw new Error(`variable --${name} introuvable`);
  return v;
};
/** Dernière couleur déclarée par une règle. */
const ruleColor = (selector: string, prop = 'color'): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const all = [...css.matchAll(new RegExp(`${esc}\\s*(?:,[^{]*)?\\{[^}]*?${prop}:\\s*(#[0-9a-f]{6})`, 'gi'))];
  const v = all.at(-1)?.[1];
  if (!v) throw new Error(`couleur de « ${selector} » introuvable`);
  return v;
};
const DEFS: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];
const minDelta = (a: string, b: string): number => Math.min(deltaE(hex(a), hex(b)), ...DEFS.map((d) => deltaE(simulate(hex(a), d), simulate(hex(b), d))));

describe('contraste des textes (4,5:1 au moins)', () => {
  const fonds = { encre: token('ink'), panneau: token('ink-2'), carte: token('ink-3') };
  for (const t of ['text', 'text-dim', 'text-faint', 'gold-hi', 'gold', 'good', 'bad']) {
    it(`--${t} sur les fonds sombres`, () => {
      for (const [nom, fond] of Object.entries(fonds)) expect(contrast(hex(token(t)), hex(fond)), `--${t} sur ${nom}`).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('texte d’os de la lanterne allumée (bouton d’action) sur sa vitre noire et sous sa lueur', () => {
    // vitre : noir d’encre ; lueur : la flamme à 22 % sur le noir (theme/boutons.css)
    for (const bg of [token('noir'), '#38230f']) expect(contrast(hex(token('os')), hex(bg))).toBeGreaterThanOrEqual(4.5);
  });
  it('journal : bon et mauvais lisibles', () => {
    for (const c of [ruleColor('.log .good'), ruleColor('.log .bad')]) expect(contrast(hex(c), hex(token('ink-2')))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('couleurs qui portent une règle : ΔE ≥ 10, même pour les daltoniens', () => {
  const pairs: [string, string, string][] = [
    ['bon / mauvais (jetons)', token('good'), token('bad')],
    ['bon / mauvais (journal)', ruleColor('.log .good'), ruleColor('.log .bad')],
    ['coffre / fontaine (carte)', '#d8a030', '#3a8ad0'],
    ['coffre / passage (carte)', '#d8a030', '#7a5ad0'],
    ['fontaine / passage (carte)', '#3a8ad0', '#7a5ad0'],
  ];
  for (const [nom, a, b] of pairs) it(nom, () => expect(minDelta(a, b)).toBeGreaterThanOrEqual(10));
});

describe('jamais la couleur seule', () => {
  it('chaque repère de la carte a sa propre forme', () => {
    const shapes = Object.values(MARKS);
    expect(new Set(shapes).size).toBe(shapes.length);
  });
  it('chaque rareté au-dessus de « commun » a son propre signe', () => {
    const marks = RARITY_MARKS.slice(1);
    expect(marks.every((m) => m.length > 0)).toBe(true);
    expect(new Set(marks).size).toBe(marks.length);
  });
});
