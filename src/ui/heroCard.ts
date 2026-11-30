import { CLASSES } from '../data/classes';
import { derive } from '../core/heroes';
import type { ClassId, Hero, Status } from '../core/types';
import { portraitUrl } from './art';
import { h } from './dom';
import { pressable } from './focus';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Médaillon de classe : portrait peint s’il existe, sinon emblème vectoriel. */
export function crest(cls: ClassId, big = false, ko = false): HTMLElement {
  const def = CLASSES[cls];
  const el = h('div.crest', { style: `--c:${def.color}` });
  if (big) el.classList.add('big');
  if (ko) el.classList.add('ko');
  const url = portraitUrl(cls);
  if (url) {
    el.append(h('img', { src: url, alt: def.name, draggable: 'false' }));
  } else {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', def.glyph);
    svg.append(p);
    el.append(svg);
  }
  return el;
}

export const STATUS_LABELS: Record<string, [string, 'good' | 'bad']> = {
  poison: ['Poison', 'bad'],
  brulure: ['Brûlure', 'bad'],
  etourdi: ['Étourdi', 'bad'],
  affaibli: ['Affaibli', 'bad'],
  brise: ['Brisé', 'bad'],
  ralenti: ['Ralenti', 'bad'],
  aveugle: ['Aveuglé', 'bad'],
  sommeil: ['Sommeil', 'bad'],
  force: ['Force', 'good'],
  rempart: ['Rempart', 'good'],
  regen: ['Régén.', 'good'],
  provoc: ['Provoc.', 'good'],
  esquive: ['Esquive', 'good'],
  bouclier: ['Bouclier', 'good'],
};

export function statusChips(list: Status[]): HTMLElement {
  return h(
    'div.statuses',
    {},
    list.map((st) => {
      const [label, tone] = STATUS_LABELS[st.id] ?? [st.id, 'bad'];
      return h('span.st', { class: tone, title: `${label} (${st.turns} tours)` }, label);
    }),
  );
}

export function bar(kind: 'hp' | 'mp', v: number, max: number): HTMLElement {
  const pct = max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0;
  return h('div.bar2', { class: kind }, h('i', { style: `width:${pct}%` }), h('span', {}, `${Math.max(0, Math.round(v))}/${max}`));
}

export interface CardData {
  hero: Hero;
  hp: number;
  mp: number;
  maxHp: number;
  maxMp: number;
  statuses: Status[];
  active?: boolean;
}

export function cardDataOf(hero: Hero): CardData {
  const d = derive(hero);
  return { hero, hp: hero.hp, mp: hero.mp, maxHp: d.maxHp, maxMp: d.maxMp, statuses: [] };
}

/** Carte de héros du bandeau d’équipe. */
export function heroCard(c: CardData, onClick?: () => void): HTMLElement {
  const ko = c.hp <= 0;
  const el = h(
    'div.hero.panel',
    { 'data-hero': c.hero.id, onclick: onClick },
    crest(c.hero.cls, false, ko),
    h(
      'div.info',
      {},
      h('div.nm', {}, h('span', {}, c.hero.name), h('small', {}, `Niv. ${c.hero.level}`)),
      bar('hp', c.hp, c.maxHp),
      bar('mp', c.mp, c.maxMp),
      h('div.row', { style: 'gap:6px;justify-content:space-between' }, h('span.row-tag', {}, c.hero.row === 'front' ? 'Avant' : 'Arrière'), statusChips(c.statuses)),
    ),
  );
  if (ko) el.classList.add('ko');
  if (c.active) el.classList.add('active');
  if (onClick) pressable(el, `${c.hero.name}, niveau ${c.hero.level}, ${Math.max(0, Math.round(c.hp))} sur ${c.maxHp} PV${ko ? ', tombé' : ''}`, onClick);
  return el;
}
