import { BOUNTIES } from '../data/bounties';
import { CONSUMABLES } from '../data/items';
import { derive } from '../core/heroes';
import { baseOf, canEquip, itemScore, itemValue, MAX_PLUS, sellValue, upgradeCost } from '../core/items';
import { BAG_LIMIT } from '../core/state';
import { buyConsumable, buyItem, innCost, lanternUpgradeCost, rest, revive, reviveCost, sellItem, upgradeItem, upgradeLantern, waypoints, type Result, type Waypoint } from '../core/town';
import { lanternCap } from '../core/state';
import type { ConsumableId, GameState } from '../core/types';
import { audio } from '../audio/audio';
import { backdrop } from './art';
import { clear, fmt, h, icon, ICONS, toast } from './dom';
import { heroCard, cardDataOf } from './heroCard';
import { itemLine } from './partyUi';
import { keepFocus } from './focus';

type Place = 'auberge' | 'forge' | 'apothicaire' | 'temple' | 'lanternier' | 'primes' | 'puits';

const PLACES: { id: Place; name: string; sub: string; icon: string; flavor: string }[] = [
  { id: 'puits', name: 'Le Puits', sub: 'Monte-charge vers les profondeurs', icon: ICONS.lift, flavor: 'Le vieux treuil grince. Le monte-charge descend jusqu’aux autels de lueur que vous avez rallumés.' },
  { id: 'auberge', name: 'La Mèche Courte', sub: 'Auberge : repos et sauvegarde', icon: ICONS.inn, flavor: 'Une salle basse qui sent la soupe d’orge et la mèche brûlée. Ici on dort, on boit, on oublie un peu.' },
  { id: 'forge', name: 'Forge de Harmond', sub: 'Armes, armures, affûtage', icon: ICONS.forge, flavor: 'Harmond frappe l’acier gris sans lever les yeux. « Montre ce que tu ramènes d’en bas. »' },
  { id: 'apothicaire', name: 'L’Alambic', sub: 'Fioles, huile, sels', icon: ICONS.shop, flavor: 'Des centaines de fioles tintent au moindre courant d’air. La vieille Méline compte tout, deux fois.' },
  { id: 'temple', name: 'Chapelle de la Flamme', sub: 'Relever les tombés', icon: ICONS.temple, flavor: 'La flamme du chœur n’a jamais été éteinte depuis la fondation de Morne. On y ramène les corps, et parfois ils repartent.' },
  { id: 'lanternier', name: 'Le Lanternier', sub: 'Améliorer la lanterne', icon: ICONS.lantern, flavor: 'Maître Oriel ajuste un verre à la pince. « Avec des éclats de lueur, je peux faire tenir votre flamme bien plus longtemps. »' },
  { id: 'primes', name: 'Tableau des primes', sub: 'Contrats sur les élites', icon: ICONS.board, flavor: 'Des affiches clouées les unes sur les autres. Certaines portent des taches qui ne sont pas de l’encre.' },
];

export interface TownHandlers {
  descend: (wp: Waypoint) => void;
  party: () => void;
  menu: () => void;
  save: () => void;
}

/** Écran de Morne, le village au-dessus du Puits. */
export class TownUi {
  readonly el: HTMLElement;
  private place: Place = 'puits';
  private head = h('div.town-head.panel.ornate');
  private list = h('div.places.panel');
  private view = h('div.place-view.panel.ornate');
  private partyEl = h('div.party');
  private forgeTab: 'acheter' | 'vendre' | 'affuter' = 'acheter';

  constructor(
    private s: GameState,
    private hd: TownHandlers,
  ) {
    this.el = h('div.town-screen', {}, backdrop('town'), h('div.town', {}, this.head, this.list, this.view), this.partyEl);
    this.render();
  }

  open(p: Place): void {
    this.place = p;
    this.render();
  }

  /** Redessine Morne en gardant la place du clavier. */
  render(): void {
    keepFocus(this.el, () => this.draw());
  }

  private draw(): void {
    const s = this.s;
    clear(this.head);
    const wicks = h('span.chip', { title: 'Mèches de la Lanterne Noire retrouvées' }, 'Mèches ', h('b', {}, `${s.wicks}/4`));
    this.head.append(
      h('div', {}, h('h2', {}, 'Morne'), h('div.dim', { style: 'font-size:0.85rem' }, s.ended ? 'La Lanterne Noire brûle de nouveau. L’Abîme vous attend.' : 'Dernier village avant le Puits')),
      h('div.spacer'),
      h('span.chip', {}, 'Or ', h('b', { 'data-gold': '1' }, fmt(s.gold))),
      h('span.chip', { title: 'Éclats de lueur' }, 'Éclats ', h('b', {}, String(s.shards))),
      wicks,
      h('button.btn.small', { onclick: () => this.hd.party() }, icon(ICONS.party, 'ic'), 'Équipe'),
      h('button.btn.small.ghost', { onclick: () => this.hd.menu(), 'aria-label': 'Menu' }, icon(ICONS.menu, 'ic')),
    );
    clear(this.list);
    for (const p of PLACES) {
      this.list.append(
        h('button.place', { class: p.id === this.place ? 'on' : '', onclick: () => (audio.play('click'), this.open(p.id)), 'data-place': p.id }, icon(p.icon), h('div', {}, h('b', {}, p.name), h('small', {}, p.sub))),
      );
    }
    clear(this.view);
    const def = PLACES.find((p) => p.id === this.place) ?? PLACES[0];
    if (def) this.view.append(h('div.row', {}, h('h2', {}, def.name)), h('p.dim', { style: 'margin:0;font-style:italic' }, def.flavor), h('div.sep'));
    this.view.append(this.body());
    clear(this.partyEl);
    s.party.forEach((hero) => this.partyEl.append(heroCard(cardDataOf(hero), () => this.hd.party())));
  }

  private done(r: Result): void {
    toast(this.el, r.msg);
    audio.play(r.ok ? 'coin' : 'bump');
    this.render();
  }

  private body(): HTMLElement {
    switch (this.place) {
      case 'puits':
        return this.puits();
      case 'auberge':
        return this.auberge();
      case 'forge':
        return this.forge();
      case 'apothicaire':
        return this.apothicaire();
      case 'temple':
        return this.temple();
      case 'lanternier':
        return this.lanternier();
      case 'primes':
        return this.primes();
    }
  }

  private puits(): HTMLElement {
    const s = this.s;
    const box = h('div.col');
    const ko = s.party.filter((x) => x.hp <= 0).length;
    const hurt = s.party.some((x) => x.hp > 0 && x.hp < derive(x).maxHp * 0.6);
    if (ko) box.append(h('div', { style: 'color:var(--bad)' }, `${ko} héros ${ko > 1 ? 'sont tombés' : 'est tombé'} : passez à la chapelle avant de redescendre.`));
    else if (hurt) box.append(h('div.dim', {}, 'Votre équipe est blessée. Une nuit à l’auberge ne serait pas de trop.'));
    const wps = waypoints(s);
    for (const wp of wps.slice().reverse()) {
      box.append(
        h(
          'div.item',
          {},
          h('div', {}, h('div.nm', {}, wp.label), h('div.bon', {}, wp.floor > 100 ? `Record : profondeur ${s.abyssBest}` : `Étage ${wp.floor}`)),
          h('div.spacer'),
          h('button.btn.primary', { onclick: () => this.hd.descend(wp), 'data-floor': wp.floor }, 'Descendre'),
        ),
      );
    }
    box.append(h('div.faint', { style: 'font-size:0.85rem' }, `Lanterne : ${Math.round(s.lantern.lueur)} / ${lanternCap(s)} de lueur (remplie à chaque retour à Morne).`));
    return box;
  }

  private auberge(): HTMLElement {
    const s = this.s;
    const cost = innCost(s);
    return h(
      'div.col',
      {},
      h('div.item', {}, h('div', {}, h('div.nm', {}, 'Une nuit au chaud'), h('div.bon', {}, 'Rend tous les PV et la Ferveur aux héros debout.')), h('div.spacer'), h('span.price', {}, `${cost} or`), h('button.btn', { onclick: () => this.done(rest(s)) }, 'Dormir')),
      h('div.item', {}, h('div', {}, h('div.nm', {}, 'Tenir son journal'), h('div.bon', {}, 'Sauvegarde la partie (elle se fait aussi toute seule régulièrement).')), h('div.spacer'), h('button.btn', { onclick: () => this.hd.save() }, icon(ICONS.save, 'ic'), 'Sauvegarder')),
      h('div.sep'),
      h('h3', {}, 'Ce qui se dit au comptoir'),
      h('p.dim', { style: 'margin:0' }, rumor(s)),
    );
  }

  private forge(): HTMLElement {
    const s = this.s;
    const box = h('div.col');
    const tabs = h('div.tabs');
    for (const [k, l] of [['acheter', 'Acheter'], ['vendre', 'Vendre'], ['affuter', 'Affûter']] as const) tabs.append(h('button.tab', { class: this.forgeTab === k ? 'on' : '', onclick: () => ((this.forgeTab = k), this.render()) }, l));
    box.append(tabs);
    if (this.forgeTab === 'acheter') {
      if (!s.shop.length) box.append(h('div.faint', {}, 'L’étal est vide. Revenez après votre prochaine descente.'));
      for (const it of s.shop) {
        const fans = s.party.filter((p) => canEquip(p, it) && itemScore(p, it) > (p.equip[baseOf(it).slot] ? itemScore(p, p.equip[baseOf(it).slot]!) : -1));
        const price = itemValue(it);
        box.append(
          itemLine(it, [
            fans.length ? h('span.cmp-up', { style: 'font-size:0.8rem' }, `▲ ${fans.map((f) => f.name).join(', ')}`) : null,
            h('span.price', {}, `${fmt(price)} or`),
            h('button.btn.small', { disabled: s.gold < price || s.bag.length >= BAG_LIMIT, onclick: () => this.done(buyItem(s, it.uid)) }, 'Acheter'),
          ]),
        );
      }
    } else if (this.forgeTab === 'vendre') {
      if (!s.bag.length) box.append(h('div.faint', {}, 'Votre sac est vide.'));
      const useless = s.bag.filter((it) => !s.party.some((p) => canEquip(p, it) && itemScore(p, it) > (p.equip[baseOf(it).slot] ? itemScore(p, p.equip[baseOf(it).slot]!) : -1)));
      if (useless.length > 1)
        box.append(
          h(
            'button.btn.small',
            {
              onclick: () => {
                let total = 0;
                for (const it of useless) {
                  total += sellValue(it);
                  sellItem(s, it.uid);
                }
                this.done({ ok: true, msg: `${useless.length} objets vendus (+${fmt(total)} or).` });
              },
            },
            `Vendre tout ce qui n’améliore personne (${useless.length})`,
          ),
        );
      for (const it of s.bag) box.append(itemLine(it, [h('span.price', {}, `+${fmt(sellValue(it))} or`), h('button.btn.small', { onclick: () => this.done(sellItem(s, it.uid)) }, 'Vendre')]));
    } else {
      box.append(h('div.dim', {}, `Harmond peut affûter une pièce jusqu’à +${MAX_PLUS} : chaque niveau renforce tous ses bonus de 12 %.`));
      for (const hero of s.party)
        for (const it of Object.values(hero.equip)) {
          if (!it) continue;
          const c = upgradeCost(it);
          box.append(itemLine(it, [h('span.faint', {}, hero.name), it.plus >= MAX_PLUS ? h('span.faint', {}, 'maximum') : h('span.price', {}, `${fmt(c)} or`), h('button.btn.small', { disabled: it.plus >= MAX_PLUS || s.gold < c, onclick: () => this.done(upgradeItem(s, it.uid)) }, 'Affûter')]));
        }
    }
    return box;
  }

  private apothicaire(): HTMLElement {
    const s = this.s;
    const box = h('div.col');
    for (const id of Object.keys(CONSUMABLES) as ConsumableId[]) {
      const c = CONSUMABLES[id];
      box.append(
        h(
          'div.item',
          {},
          h('div', {}, h('div.nm', {}, c.name, h('span.faint', { style: 'font-weight:400' }, `  · en stock : ${s.consumables[id]}`)), h('div.bon', {}, c.desc)),
          h('div.spacer'),
          h('span.price', {}, `${c.price} or`),
          h('button.btn.small', { disabled: s.gold < c.price, onclick: () => this.done(buyConsumable(s, id)), 'data-buy': id }, '×1'),
          h('button.btn.small', { disabled: s.gold < c.price * 5, onclick: () => this.done(buyConsumable(s, id, 5)) }, '×5'),
        ),
      );
    }
    return box;
  }

  private temple(): HTMLElement {
    const s = this.s;
    const box = h('div.col');
    const ko = s.party.map((p, i) => ({ p, i })).filter((x) => x.p.hp <= 0);
    if (!ko.length) box.append(h('div.dim', {}, 'Tous vos compagnons tiennent debout. La flamme vous salue.'));
    for (const { p, i } of ko) {
      const c = reviveCost(p.level);
      box.append(h('div.item', {}, h('div', {}, h('div.nm', {}, p.name), h('div.bon', {}, `Niveau ${p.level} · tombé au combat`)), h('div.spacer'), h('span.price', {}, `${c} or`), h('button.btn', { disabled: s.gold < c, onclick: () => this.done(revive(s, i)) }, 'Relever')));
    }
    return box;
  }

  private lanternier(): HTMLElement {
    const s = this.s;
    const box = h('div.col');
    const rows: ['cap' | 'eff', string, string, number][] = [
      ['cap', 'Réservoir', `Contenance : ${lanternCap(s)} lueur (+50 par niveau)`, s.lantern.capLvl],
      ['eff', 'Mèche tressée', 'Chaque pas consomme moins de lueur', s.lantern.effLvl],
    ];
    for (const [k, name, desc, lvl] of rows) {
      const c = lanternUpgradeCost(k, s);
      box.append(
        h(
          'div.item',
          {},
          h('div', {}, h('div.nm', {}, `${name} — niveau ${lvl}/4`), h('div.bon', {}, desc)),
          h('div.spacer'),
          c ? h('span.price', {}, `${fmt(c.gold)} or · ${c.shards} éclat${c.shards > 1 ? 's' : ''}`) : h('span.faint', {}, 'maximum'),
          h('button.btn.small', { disabled: !c || s.gold < c.gold || s.shards < c.shards, onclick: () => this.done(upgradeLantern(s, k)) }, 'Améliorer'),
        ),
      );
    }
    box.append(h('div.faint', { style: 'font-size:0.85rem' }, 'Les éclats de lueur tombent des élites, des gardiens et de certains coffres. Sans lumière, les monstres attaquent plus souvent et vos coups portent moins.'));
    return box;
  }

  private primes(): HTMLElement {
    const s = this.s;
    const box = h('div.col');
    for (const b of BOUNTIES) {
      const paid = s.paid.includes(b.id);
      const known = b.floor <= Math.max(1, s.maxFloor) + 1;
      box.append(
        h(
          'div.item',
          { style: paid ? 'opacity:0.5' : '' },
          h('div', {}, h('div.nm', {}, known ? b.title : '???'), h('div.bon', {}, known ? `${b.text} (étage ${b.floor})` : 'Une affiche à moitié arrachée. Il faudra descendre plus bas.')),
          h('div.spacer'),
          paid ? h('span.cmp-up', {}, 'Payée ✓') : h('span.price', {}, `${b.gold} or · ${b.shards} éclat${b.shards > 1 ? 's' : ''}`),
        ),
      );
    }
    box.append(h('div.faint', { style: 'font-size:0.85rem' }, 'Les primes sont versées automatiquement à votre retour à Morne.'));
    return box;
  }
}

function rumor(s: GameState): string {
  const r = [
    'On dit que les murs des Caves Salines sonnent creux par endroits. Une rôdeuse saurait lesquels.',
    'Les morts de la Nécropole craignent le feu sacré. Un Lumen vaut trois épées, là-dessous.',
    'Dans la Fonderie Muette, les leviers ouvrent des herses que personne n’a franchies depuis cent ans.',
    'Le Jardin Sans Soleil endort les imprudents. Gardez du sel purifiant dans vos poches.',
    'Sans lueur, la Compagnie de 1312 a tourné en rond trois jours avant d’être retrouvée. Ou ce qu’il en restait.',
    'Les autels de lueur referment les plaies, mais une seule fois entre deux passages à Morne.',
  ];
  return r[(s.stats.steps + s.wicks + s.stats.battles) % r.length] ?? r[0] ?? '';
}
