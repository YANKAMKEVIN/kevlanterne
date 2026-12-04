import { ZONES } from '../data/floors';
import { getFloor } from '../core/floor';
import type { Floor } from '../core/floor';
import { lanternCap } from '../core/state';
import type { GameState } from '../core/types';
import { DIR_NAMES } from '../core/types';
import type { Action } from '../game/input';
import { clear, h, icon, ICONS } from './dom';
import { cardDataOf, heroCard, type CardData } from './heroCard';
import { drawMap } from './mapView';

export type Tone = 'info' | 'good' | 'bad' | 'lore';

/**
 * Palier de lueur de l’interface (3 : lanterne pleine, 0 : éteinte). Les traits du HUD suivent la
 * lanterne du jeu : ils pâlissent quand elle baisse, sans jamais passer sous le contraste requis.
 */
export function lueurLevel(ratio: number): 0 | 1 | 2 | 3 {
  if (ratio >= 0.5) return 3;
  if (ratio >= 0.18) return 2;
  return ratio > 0 ? 1 : 0;
}

/** Interface d’exploration : lieu, boussole, lanterne, minicarte, journal, équipe, commandes. */
export class Hud {
  readonly el: HTMLElement;
  private name = h('div.name');
  private sub = h('div.sub');
  private compass = h('div.compass');
  private lanternEl = h('div.lantern');
  private lanternFill = h('div.fill');
  private lanternTxt = h('small.dim');
  private mini = h('canvas');
  private logEl = h('div.log');
  private partyEl = h('div.party');
  private actionsEl: HTMLElement;
  private dpadEl: HTMLElement;
  private top: HTMLElement;
  private lines: HTMLElement[] = [];
  private lastParty = '';

  constructor(
    act: (a: Action | 'examine') => void,
    private onHero: (idx: number) => void,
  ) {
    this.lanternEl.append(icon(ICONS.lantern, 'ic'), h('div.bar', {}, this.lanternFill), this.lanternTxt);
    for (const n of DIR_NAMES) this.compass.append(h('span', {}, n[0] ?? ''));
    this.top = h(
      'div.hud-top',
      {},
      h('div.where.panel.ornate', {}, this.name, this.sub, this.compass, this.lanternEl),
      h('div.minimap.panel', { onclick: () => act('map'), title: 'Carte (M)' }, this.mini),
    );
    const ib = (a: Action | 'examine', ic: string, label: string, key: string) =>
      h('button.icon-btn.btn', { onclick: () => act(a), title: `${label} (${key})`, 'data-act': a }, icon(ic), h('span', {}, label));
    this.actionsEl = h(
      'div.actions',
      {},
      ib('map', ICONS.map, 'Carte', 'M'),
      ib('party', ICONS.party, 'Équipe', 'I'),
      ib('examine', ICONS.eye, 'Fouiller', 'Espace'),
      ib('oil', ICONS.oil, 'Huile', 'L'),
      ib('menu', ICONS.menu, 'Menu', 'Échap'),
    );
    const pad = (a: Action, label: string, title: string) => h('button.btn', { onclick: () => act(a), title, 'aria-label': title, 'data-act': a }, label);
    this.dpadEl = h(
      'div.dpad',
      {},
      pad('turnL', '↺', 'Pivoter à gauche (Q / ←)'),
      pad('fwd', '▲', 'Avancer (Z / W / ↑)'),
      pad('turnR', '↻', 'Pivoter à droite (E / →)'),
      pad('left', '◀', 'Pas de côté à gauche (A)'),
      pad('back', '▼', 'Reculer (S / ↓)'),
      pad('right', '▶', 'Pas de côté à droite (D)'),
    );
    this.el = h('div.hud', {}, this.top, this.logEl, this.actionsEl, this.dpadEl, this.partyEl);
  }

  /** Mode combat : on garde l’équipe, on masque l’exploration. */
  setMode(mode: 'explore' | 'battle'): void {
    const ex = mode === 'explore';
    this.top.style.display = ex ? '' : 'none';
    this.actionsEl.style.display = ex ? '' : 'none';
    this.dpadEl.style.display = ex ? '' : 'none';
    this.logEl.style.display = ex ? '' : 'none';
  }

  update(s: GameState): void {
    if (s.location.kind !== 'dungeon') return;
    const f: Floor = getFloor(s.location.floor, s.abyssSeed);
    const zone = ZONES[f.zone - 1] ?? ZONES[0];
    document.documentElement.style.setProperty('--zone', zone.color);
    this.name.textContent = f.def.name;
    this.sub.textContent = f.abyss ? `L’Abîme · profondeur ${f.id - 100}` : `${zone.name} · étage ${f.id}`;
    [...this.compass.children].forEach((c, i) => c.classList.toggle('on', i === (s.location.kind === 'dungeon' ? s.location.dir : 0)));
    const cap = lanternCap(s);
    const r = s.lantern.lueur / cap;
    this.lanternFill.style.width = `${Math.max(0, r * 100)}%`;
    this.lanternTxt.textContent = `${Math.ceil(s.lantern.lueur)}`;
    this.lanternEl.classList.toggle('low', r < 0.18);
    const palier = String(lueurLevel(r));
    if (this.el.dataset.lueur !== palier) this.el.dataset.lueur = palier;
    this.lanternEl.title = `Lueur de la lanterne : ${Math.ceil(s.lantern.lueur)} / ${cap}`;
    drawMap(this.mini, s, f, { cell: 12, radius: 6 });
    const oilBtn = this.actionsEl.querySelector('[data-act="oil"] span');
    if (oilBtn) oilBtn.textContent = `Huile ${s.consumables.huile}`;
    this.renderParty(s.party.map(cardDataOf));
  }

  renderParty(cards: CardData[]): void {
    const sig = JSON.stringify(cards.map((c) => [c.hero.id, c.hp, c.mp, c.maxHp, c.maxMp, c.hero.level, c.hero.row, c.active, c.statuses.map((x) => x.id + x.turns)]));
    if (sig === this.lastParty) return;
    this.lastParty = sig;
    clear(this.partyEl);
    cards.forEach((c, i) => this.partyEl.append(heroCard(c, () => this.onHero(i))));
  }

  /** Élément DOM de la carte d’un héros (pour les chiffres flottants). */
  heroEl(idx: number): HTMLElement | null {
    return this.partyEl.children[idx] as HTMLElement | null;
  }

  log(text: string, tone: Tone = 'info'): void {
    const line = h('div', { class: tone }, text);
    this.logEl.append(line);
    this.lines.push(line);
    while (this.lines.length > 4) this.lines.shift()?.remove();
    const ttl = tone === 'lore' ? 9000 : 5000;
    setTimeout(() => {
      line.style.opacity = '0';
      setTimeout(() => {
        line.remove();
        this.lines = this.lines.filter((l) => l !== line);
      }, 650);
    }, ttl);
  }

  clearLog(): void {
    this.lines.forEach((l) => l.remove());
    this.lines = [];
  }
}
