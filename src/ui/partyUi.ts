import { CLASSES } from '../data/classes';
import { CONSUMABLES, RARITY_MARKS, RARITY_NAMES, UNIQUE_BY_ID } from '../data/items';
import { skill as skillDef } from '../data/skills';
import { castField, fieldSkills, useField } from '../core/field';
import { derive, knownSkills, SLOTS, xpForLevel } from '../core/heroes';
import { baseOf, canEquip, describeBonuses, itemScore, sellValue } from '../core/items';
import { equip, unequip } from '../core/town';
import type { ConsumableId, GameState, Item, Slot } from '../core/types';
import { audio } from '../audio/audio';
import { clear, fmt, h, modal } from './dom';
import { bar, crest } from './heroCard';
import { keepFocus } from './focus';

export const SLOT_NAMES: Record<Slot, string> = { arme: 'Arme', armure: 'Armure', tete: 'Tête', acc: 'Bijou' };

/** Signe de rareté devant un nom d’objet (rien pour un objet commun). */
function rarityMark(it: Item): HTMLElement | null {
  const mark = RARITY_MARKS[it.rarity];
  return mark ? h('span.rar-mark', { title: RARITY_NAMES[it.rarity] ?? '' }, `${mark} `) : null;
}

export function itemLine(it: Item, extra: (HTMLElement | string | null)[] = [], cmp?: number): HTMLElement {
  const bon = describeBonuses(it).join(' · ');
  const u = it.unique ? UNIQUE_BY_ID[it.unique] : undefined;
  return h(
    'div.item',
    { 'data-uid': it.uid, title: u ? u.lore : `${RARITY_NAMES[it.rarity]} · palier ${it.tier}` },
    h(
      'div',
      { style: 'min-width:0' },
      h('div.nm', { class: `rar${it.rarity}` }, rarityMark(it), it.name, it.plus ? ` +${it.plus}` : ''),
      h('div.bon', {}, `${SLOT_NAMES[baseOf(it).slot]} · ${bon || 'aucun bonus'}`),
      cmp !== undefined && cmp !== 0 ? h('div.bon', { class: cmp > 0 ? 'cmp-up' : 'cmp-down' }, cmp > 0 ? `▲ meilleur (+${cmp})` : `▼ moins bon (${cmp})`) : null,
    ),
    h('div.spacer'),
    ...extra,
  );
}

const STAT_ROWS: [string, (d: ReturnType<typeof derive>) => string][] = [
  ['PV max', (d) => fmt(d.maxHp)],
  ['Ferveur max', (d) => fmt(d.maxMp)],
  ['Attaque', (d) => fmt(d.atk)],
  ['Magie', (d) => fmt(d.mag)],
  ['Défense', (d) => fmt(d.def)],
  ['Résistance', (d) => fmt(d.res)],
  ['Vitesse', (d) => fmt(d.spd)],
  ['Critique', (d) => `${Math.round(d.crit)} %`],
  ['Force · Agilité', (d) => `${d.for} · ${d.agi}`],
  ['Intellect · Esprit', (d) => `${d.int} · ${d.esp}`],
  ['Endurance', (d) => `${d.end}`],
];

/** Fiche d’équipe : statistiques, équipement, sac, soins hors combat, rangs. */
export function openParty(root: HTMLElement, s: GameState, start = 0, onChange: () => void = () => {}): void {
  let idx = Math.max(0, Math.min(s.party.length - 1, start));
  let tab: 'equip' | 'skills' | 'items' = 'equip';
  const m = modal(root, 'Compagnie', { wide: true, onClose: onChange });
  const tabs = h('div.tabs');
  const content = h('div.col', { style: 'min-height:0;flex:1' });
  m.body.append(tabs, content);
  const msg = (t: string) => {
    const el = m.body.querySelector('.party-msg');
    if (el) el.textContent = t;
  };

  // reconstruire la fiche garde la place du clavier (bouton Équiper, onglet…)
  const render = (): void => keepFocus(m.body, draw);
  const draw = (): void => {
    clear(tabs);
    s.party.forEach((hero, i) => tabs.append(h('button.tab', { class: i === idx ? 'on' : '', onclick: () => ((idx = i), render()) }, hero.name)));
    tabs.append(h('div.spacer'));
    for (const [k, label] of [['equip', 'Équipement'], ['skills', 'Compétences'], ['items', 'Objets']] as const) tabs.append(h('button.tab', { class: tab === k ? 'on' : '', onclick: () => ((tab = k), render()) }, label));
    clear(content);
    const hero = s.party[idx];
    if (!hero) return;
    const d = derive(hero);
    const def = CLASSES[hero.cls];
    const next = xpForLevel(hero.level + 1);
    const left = h(
      'div.col',
      {},
      h('div.row', {}, crest(hero.cls, true, hero.hp <= 0), h('div', {}, h('h3', {}, hero.name), h('div.dim', {}, `${def.title} · niveau ${hero.level}`), h('div.faint', {}, def.role))),
      bar('hp', hero.hp, d.maxHp),
      bar('mp', hero.mp, d.maxMp),
      h('div.faint', { style: 'font-size:0.8rem' }, `Expérience : ${fmt(hero.xp)} / ${fmt(next)}`),
      h('div.stats', {}, STAT_ROWS.flatMap(([l, f]) => [h('span', {}, l), h('span', {}, f(d))])),
      h(
        'div.row',
        {},
        h('span.dim', {}, 'Rang :'),
        h('button.btn.small', { class: hero.row === 'front' ? 'primary' : 'ghost', onclick: () => ((hero.row = 'front'), render()) }, 'Avant'),
        h('button.btn.small', { class: hero.row === 'back' ? 'primary' : 'ghost', onclick: () => ((hero.row = 'back'), render()) }, 'Arrière'),
      ),
      h('div.faint', { style: 'font-size:0.78rem' }, 'Le rang avant encaisse les coups de mêlée ; le rang arrière est protégé mais frappe moins fort au contact (sauf arcs et magie).'),
    );
    let right: HTMLElement;
    if (tab === 'equip') right = equipTab(s, idx, render, msg);
    else if (tab === 'skills') right = skillsTab(s, idx, render, msg);
    else right = itemsTab(s, idx, render, msg);
    content.append(h('div.sheet', {}, left, h('div.col.scroll', { style: 'min-height:0' }, h('div.party-msg.dim'), right)));
  };
  render();
}

function equipTab(s: GameState, idx: number, render: () => void, msg: (t: string) => void): HTMLElement {
  const hero = s.party[idx];
  const box = h('div.col');
  if (!hero) return box;
  for (const slot of SLOTS) {
    const it = hero.equip[slot];
    box.append(
      h(
        'div.slotline',
        {},
        h('span.lbl', {}, SLOT_NAMES[slot]),
        it ? h('span', { class: `rar${it.rarity}` }, rarityMark(it), `${it.name}${it.plus ? ` +${it.plus}` : ''}`) : h('span.faint', {}, '— vide —'),
        h('div.spacer'),
        it ? h('span.faint', { style: 'font-size:0.78rem' }, describeBonuses(it).join(' · ')) : null,
        it ? h('button.btn.small.ghost', { onclick: () => (msg(unequip(s, idx, slot).msg), render()) }, 'Retirer') : null,
      ),
    );
  }
  box.append(h('div.sep'), h('h3', {}, `Sac (${s.bag.length})`));
  const usable = s.bag.filter((it) => canEquip(hero, it)).sort((a, b) => itemScore(hero, b) - itemScore(hero, a));
  const other = s.bag.length - usable.length;
  if (!usable.length) box.append(h('div.faint', {}, 'Rien dans le sac que ce héros puisse porter.'));
  for (const it of usable) {
    const cur = hero.equip[baseOf(it).slot];
    const cmp = Math.round((itemScore(hero, it) - (cur ? itemScore(hero, cur) : 0)) * 10) / 10;
    box.append(
      itemLine(
        it,
        [
          h('button.btn.small', {
            onclick: () => {
              const r = equip(s, idx, it.uid);
              msg(r.msg);
              if (r.ok) audio.play('click');
              render();
            },
          }, 'Équiper'),
        ],
        cmp,
      ),
    );
  }
  if (other > 0) box.append(h('div.faint', { style: 'font-size:0.8rem' }, `${other} autre${other > 1 ? 's' : ''} objet${other > 1 ? 's' : ''} pour d’autres classes (vendables à Morne, ${fmt(s.bag.filter((it) => !canEquip(hero, it)).reduce((a, it) => a + sellValue(it), 0))} or).`));
  return box;
}

function skillsTab(s: GameState, idx: number, render: () => void, msg: (t: string) => void): HTMLElement {
  const hero = s.party[idx];
  const box = h('div.col');
  if (!hero) return box;
  const known = new Set(knownSkills(hero));
  const field = fieldSkills(s, idx);
  for (const [lvl, id] of CLASSES[hero.cls].skills) {
    const sk = skillDef(id);
    const has = known.has(id);
    const castable = field.includes(id) && s.location.kind === 'dungeon';
    const targets = sk.target === 'ally' ? s.party.map((p, i) => ({ p, i })).filter((x) => x.p.hp > 0) : [];
    box.append(
      h(
        'div.item',
        { style: has ? '' : 'opacity:0.45' },
        h('div', {}, h('div.nm', {}, sk.name, h('span.faint', { style: 'font-weight:400' }, has ? `  ·  ${sk.cost} FE${sk.lueur ? ` · ${sk.lueur} lueur` : ''}` : `  ·  niveau ${lvl}`)), h('div.bon', {}, sk.desc)),
        h('div.spacer'),
        castable && sk.target === 'ally'
          ? h('div.row', { style: 'gap:4px;flex-wrap:wrap;justify-content:flex-end' }, targets.map((x) => h('button.btn.small', { onclick: () => (msg(castField(s, idx, id, x.i).msg), audio.play('heal'), render()) }, x.p.name)))
          : castable
            ? h('button.btn.small', { onclick: () => (msg(castField(s, idx, id).msg), audio.play('heal'), render()) }, 'Lancer')
            : null,
      ),
    );
  }
  return box;
}

function itemsTab(s: GameState, idx: number, render: () => void, msg: (t: string) => void): HTMLElement {
  const box = h('div.col');
  const ids = Object.keys(CONSUMABLES) as ConsumableId[];
  for (const id of ids) {
    const c = CONSUMABLES[id];
    const n = s.consumables[id];
    const inDungeon = s.location.kind === 'dungeon';
    const usable = c.field && n > 0 && (inDungeon || (id !== 'retour' && id !== 'huile'));
    const btns: HTMLElement[] = [];
    if (usable) {
      if (c.target === 'ally') {
        const hero = s.party[idx];
        if (hero && hero.hp > 0) btns.push(h('button.btn.small', { onclick: () => (msg(useField(s, id, idx).msg), audio.play('heal'), render()) }, `Sur ${hero.name}`));
      } else if (c.target === 'koAlly') {
        s.party.forEach((p, i) => p.hp <= 0 && btns.push(h('button.btn.small', { onclick: () => (msg(useField(s, id, i).msg), render()) }, p.name)));
      } else btns.push(h('button.btn.small', { onclick: () => (msg(useField(s, id).msg), render()) }, 'Utiliser'));
    }
    box.append(h('div.item', {}, h('div', {}, h('div.nm', {}, `${c.name} × ${n}`), h('div.bon', {}, c.desc)), h('div.spacer'), ...btns));
  }
  box.append(h('div.faint', { style: 'font-size:0.8rem' }, `Or : ${fmt(s.gold)} · Éclats de lueur : ${s.shards} · Clés : ${s.keys.length ? s.keys.length : 'aucune'}`));
  return box;
}
