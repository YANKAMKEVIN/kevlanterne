import { CONSUMABLES } from '../data/items';
import type { MonsterDef } from '../data/monsters';
import { skill as skillDef, type SkillDef } from '../data/skills';
import type { Command } from '../core/combat';
import type { Fighter } from '../core/fighter';
import type { ConsumableId, GameState } from '../core/types';
import { h, icon, ICONS } from './dom';

/**
 * Panneaux d’ordres du combat (compétences, objets, ciblage), construits sans
 * état : BattleUi fournit le héros, l’état de la partie et les actions.
 */

export const ELEM_NAMES: Record<string, string> = { phys: '', feu: 'feu', givre: 'givre', foudre: 'foudre', sacre: 'sacré', ombre: 'ombre', poison: 'poison' };
export const TARGET_HINT: Record<string, string> = {
  enemy: 'un ennemi',
  enemies: 'tous les ennemis',
  frontRow: 'rang avant ennemi',
  ally: 'un allié',
  allies: 'toute l’équipe',
  self: 'soi',
  koAlly: 'un allié tombé',
};

export function canPay(s: GameState, f: Fighter, sk: SkillDef): boolean {
  return f.mp >= sk.cost && (!sk.lueur || s.lantern.lueur >= sk.lueur);
}

/** Infobulle d’un monstre : description, faiblesses, résistances. */
export function foeTitle(def: MonsterDef): string {
  const names = (l: string[]) => l.map((e) => ELEM_NAMES[e] || e).join(', ');
  return `${def.desc}${def.weak.length ? `\nFaible : ${names(def.weak)}` : ''}${def.resist.length ? `\nRésiste : ${names(def.resist)}` : ''}`;
}

export interface CommandActions {
  back: (() => void) | null;
  autoTurn: () => void;
  toggleAuto: () => void;
  flee: (() => void) | null;
  skill: (sk: SkillDef) => void;
  defend: () => void;
  items: () => void;
}

/** Ordres d’un héros : en-tête (retour, auto, fuite) et grille des compétences. */
export function commandPanel(s: GameState, f: Fighter, a: CommandActions): HTMLElement[] {
  const head = h(
    'div.row',
    {},
    h('div.who', {}, `${f.name} — que faire ?`),
    h('div.spacer'),
    a.back ? h('button.btn.small.ghost', { onclick: a.back }, icon(ICONS.back, 'ic'), 'Retour') : null,
    h('button.btn.small', { onclick: a.autoTurn, title: 'Ordres automatiques pour ce tour (R)' }, icon(ICONS.auto, 'ic'), 'Auto'),
    h('button.btn.small', { onclick: a.toggleAuto, 'data-auto': '1', title: 'Combat automatique jusqu’à la fin' }, 'Tout auto'),
    a.flee ? h('button.btn.small.danger', { onclick: a.flee }, icon(ICONS.flee, 'ic'), 'Fuir') : null,
  );
  const grid = h('div.grid');
  for (const [id] of f.skills) {
    const sk = skillDef(id);
    const cost = [sk.cost ? `${sk.cost} FE` : '', sk.lueur ? `${sk.lueur} lueur` : ''].filter(Boolean).join(' · ');
    grid.append(
      h(
        'button.btn',
        { onclick: () => a.skill(sk), disabled: !canPay(s, f, sk), title: `${sk.desc} — cible : ${TARGET_HINT[sk.target] ?? ''}`, 'data-skill': id },
        h('span', {}, sk.name),
        h('small', {}, [cost || 'gratuit', sk.elem && sk.elem !== 'phys' ? ELEM_NAMES[sk.elem] : ''].filter(Boolean).join(' · ')),
      ),
    );
  }
  grid.append(h('button.btn', { onclick: a.defend, title: 'Réduit les dégâts subis et rend un peu de Ferveur.' }, h('span', {}, 'Défendre'), h('small', {}, '+ Ferveur')));
  grid.append(h('button.btn', { onclick: a.items }, h('span', {}, 'Objets'), h('small', {}, 'sac de l’équipe')));
  return [head, grid];
}

/** Objets utilisables en combat ; le stock tient compte des ordres déjà donnés ce tour. */
export function itemPanel(s: GameState, f: Fighter, pending: readonly Command[], choose: (id: ConsumableId) => void, back: () => void): HTMLElement[] {
  const grid = h('div.grid');
  const ids = (Object.keys(CONSUMABLES) as ConsumableId[]).filter((id) => CONSUMABLES[id].battle);
  for (const id of ids) {
    const c = CONSUMABLES[id];
    const n = s.consumables[id] - pending.filter((x) => x.kind === 'item' && x.item === id).length;
    grid.append(h('button.btn', { onclick: () => choose(id), disabled: n <= 0, title: c.desc, 'data-item': id }, h('span', {}, c.name), h('small', {}, `× ${n}`)));
  }
  return [h('div.row', {}, h('div.who', {}, `${f.name} — objets`), h('div.spacer'), h('button.btn.small.ghost', { onclick: back }, icon(ICONS.back, 'ic'), 'Retour')), grid];
}

/** Bandeau de ciblage avec bouton Annuler. */
export function targetPanel(msg: string, cancel: () => void): HTMLElement {
  return h('div.row', {}, h('div.who', {}, msg), h('div.spacer'), h('button.btn.small.ghost', { onclick: cancel }, icon(ICONS.back, 'ic'), 'Annuler'));
}
