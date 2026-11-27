import { CONSUMABLES, RARITY_NAMES } from '../data/items';
import { CLASSES } from '../data/classes';
import { skill as skillDef } from '../data/skills';
import { getFloor } from '../core/floor';
import type { BattleOutcome } from '../core/battleFlow';
import { sellValue } from '../core/items';
import { sellItem } from '../core/town';
import type { ConsumableId, GameState } from '../core/types';
import type { Settings } from '../game/settings';
import { audio } from '../audio/audio';
import { clear, fmt, h, icon, ICONS, modal, toast } from './dom';
import { drawMap, mapCompletion } from './mapView';
import { itemLine } from './partyUi';
import { backdrop } from './art';

/** Note trouvée dans le donjon, sur parchemin. */
export function noteCard(root: HTMLElement, title: string, text: string, onClose: () => void = () => {}): void {
  const close = (): void => {
    ov.remove();
    document.removeEventListener('keydown', key, true);
    onClose();
  };
  const key = (e: KeyboardEvent): void => {
    if (['Escape', 'Enter', 'Space'].includes(e.code)) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  const ov = h('div.overlay', { onclick: (e: Event) => e.target === ov && close() }, h('div.note-card', {}, h('h2', {}, title), ...text.split('\n').map((p) => h('p', { style: 'margin:0 0 8px' }, p)), h('button.btn', { onclick: close, 'data-btn': 'note-ok' }, 'Continuer')));
  root.append(ov);
  document.addEventListener('keydown', key, true);
}

/** Carte complète de l’étage. */
export function mapModal(root: HTMLElement, s: GameState, onClose: () => void): void {
  if (s.location.kind !== 'dungeon') return;
  const f = getFloor(s.location.floor, s.abyssSeed);
  const m = modal(root, f.def.name, { wide: true, onClose });
  const c = h('canvas.map-canvas');
  const cell = Math.max(8, Math.min(26, Math.floor(Math.min(900 / f.w, 560 / f.h))));
  drawMap(c, s, f, { cell });
  m.body.append(
    c,
    h(
      'div.row',
      { style: 'flex-wrap:wrap;font-size:0.82rem;margin-top:6px' },
      h('span.chip', {}, 'Exploré ', h('b', {}, `${Math.round(mapCompletion(s, f) * 100)} %`)),
      h('span.faint', {}, '▲ montée · ▼ descente · ● or : coffre · ● bleu : fontaine · ● couleur de zone : autel · ! ennemi redoutable · ✎ note · ⚿ serrure · ⚷ clé'),
    ),
  );
  const onKey = (e: KeyboardEvent): void => {
    if (e.code === 'KeyM' || e.code === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      document.removeEventListener('keydown', onKey, true);
      m.close();
    }
  };
  document.addEventListener('keydown', onKey, true);
}

/** Récapitulatif de fin de combat. */
export function resultsCard(root: HTMLElement, s: GameState, o: BattleOutcome, onClose: () => void): void {
  if (o.result === 'fled') return onClose();
  const win = o.result === 'win';
  const m = modal(root, win ? 'Victoire' : 'La Compagnie est tombée', { onClose });
  if (!win) {
    m.body.append(
      h('p', {}, 'Des mineurs de Morne vous retrouvent, inconscients, au pied du Puits. Ils ont gardé une partie de votre or pour leur peine.'),
      h('p.dim', {}, `Or perdu : ${fmt(-o.gold)}. Vos héros se réveillent à Morne avec peu de forces : passez à l’auberge.`),
    );
  } else {
    const chips = h('div.row', { style: 'flex-wrap:wrap' }, h('span.chip', {}, 'Expérience ', h('b', {}, `+${fmt(o.xp)}`)), h('span.chip', {}, 'Or ', h('b', {}, `+${fmt(o.gold)}`)), o.shards ? h('span.chip', {}, 'Éclats ', h('b', {}, `+${o.shards}`)) : null);
    m.body.append(chips);
    for (const lu of o.levelUps) {
      const hero = s.party.find((x) => x.id === lu.hero);
      if (!hero) continue;
      m.body.append(h('div.item', {}, h('div', {}, h('div.nm', { style: `color:${CLASSES[hero.cls].color}` }, `${hero.name} atteint le niveau ${lu.level} !`), lu.learned.length ? h('div.bon', {}, `Nouvelle compétence : ${lu.learned.map((id) => skillDef(id).name).join(', ')}`) : null)));
    }
    if (o.levelUps.length) audio.play('level');
    if (o.items.length) {
      m.body.append(h('h3', {}, 'Butin'));
      for (const it of o.items) m.body.append(itemLine(it, [h('span.faint', {}, RARITY_NAMES[it.rarity] ?? '')]));
      if (o.items.some((it) => it.rarity >= 3)) audio.play('chest');
    }
    if (o.wick) m.body.append(h('p', { style: 'color:var(--gold-hi);font-family:var(--font-title)' }, `Mèche de la Lanterne Noire retrouvée (${o.wick}/4) !`));
  }
  const ok = h('button.btn.primary', { onclick: () => m.close(), 'data-btn': 'results-ok' }, 'Continuer');
  m.body.append(h('div.row', { style: 'margin-top:10px' }, h('div.spacer'), ok));
  setTimeout(() => ok.focus(), 50);
  const key = (e: KeyboardEvent): void => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      document.removeEventListener('keydown', key, true);
      m.close();
    }
  };
  document.addEventListener('keydown', key, true);
}

/** Coffre ouvert : affiche le contenu. */
export function chestCard(root: HTMLElement, items: import('../core/types').Item[], gold: number, shards: number, onClose: () => void): void {
  const m = modal(root, 'Coffre', { onClose });
  m.body.append(h('div.row', {}, h('span.chip', {}, 'Or ', h('b', {}, `+${fmt(gold)}`)), shards ? h('span.chip', {}, 'Éclats ', h('b', {}, `+${shards}`)) : null));
  for (const it of items) m.body.append(itemLine(it, [h('span.faint', {}, RARITY_NAMES[it.rarity] ?? '')]));
  const ok = h('button.btn.primary', { onclick: () => m.close(), 'data-btn': 'chest-ok' }, 'Prendre');
  m.body.append(h('div.row', {}, h('div.spacer'), ok));
  const key = (e: KeyboardEvent): void => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      document.removeEventListener('keydown', key, true);
      m.close();
    }
  };
  document.addEventListener('keydown', key, true);
}

/** Marchand ambulant croisé dans le donjon : consommables un peu plus chers, rachat du butin. */
export function merchantModal(root: HTMLElement, s: GameState, name: string, onClose: () => void): void {
  const m = modal(root, name, { onClose });
  const render = (): void => {
    clear(m.body);
    m.body.append(h('p.dim', { style: 'margin:0;font-style:italic' }, '« Ah, des clients ! Ici-bas, tout se paie un peu plus cher… mais je rachète ce que vous trouvez. »'), h('span.chip', {}, 'Or ', h('b', {}, fmt(s.gold))));
    for (const id of ['soin', 'grandSoin', 'ferveur', 'huile', 'sel', 'braise', 'retour'] as ConsumableId[]) {
      const c = CONSUMABLES[id];
      const price = Math.round(c.price * 1.25);
      m.body.append(
        h(
          'div.item',
          {},
          h('div', {}, h('div.nm', {}, `${c.name} (× ${s.consumables[id]})`), h('div.bon', {}, c.desc)),
          h('div.spacer'),
          h('span.price', {}, `${price} or`),
          h('button.btn.small', {
            disabled: s.gold < price,
            onclick: () => {
              s.gold -= price;
              s.consumables[id] += 1;
              audio.play('coin');
              render();
            },
          }, 'Acheter'),
        ),
      );
    }
    if (s.bag.length) {
      m.body.append(h('h3', {}, 'Revendre'));
      for (const it of s.bag) m.body.append(itemLine(it, [h('span.price', {}, `+${fmt(sellValue(it))} or`), h('button.btn.small', { onclick: () => (sellItem(s, it.uid), audio.play('coin'), render()) }, 'Vendre')]));
    }
  };
  render();
}

export interface MenuHandlers {
  save: () => void;
  options: () => void;
  quit: () => void;
  close: () => void;
}

/** Menu de pause. */
export function pauseMenu(root: HTMLElement, s: GameState, hd: MenuHandlers): void {
  const m = modal(root, 'Halte', { onClose: hd.close });
  const t = s.stats.playTime;
  m.body.append(
    h(
      'div.stats',
      { style: 'margin-bottom:8px' },
      ...[
        ['Temps de jeu', `${Math.floor(t / 3600)} h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`],
        ['Pas', fmt(s.stats.steps)],
        ['Combats', fmt(s.stats.battles)],
        ['Monstres vaincus', fmt(s.stats.kills)],
        ['Coffres ouverts', fmt(s.stats.chests)],
        ['Étage le plus profond', String(s.maxFloor)],
        ['Mèches retrouvées', `${s.wicks} / 4`],
        ['Abîme (record)', s.abyssBest ? `profondeur ${s.abyssBest}` : '—'],
      ].flatMap(([a, b]) => [h('span', {}, a), h('span', {}, b)]),
    ),
    h('button.btn.primary', { onclick: () => m.close() }, 'Reprendre'),
    h('button.btn', { onclick: () => (hd.save(), toast(root, 'Partie sauvegardée.')) }, icon(ICONS.save, 'ic'), 'Sauvegarder'),
    h('button.btn', { onclick: () => (m.close(), hd.options()) }, 'Options'),
    h('button.btn.ghost', { onclick: () => (hd.save(), m.close(), hd.quit()) }, 'Sauvegarder et quitter'),
    h('div.faint', { style: 'font-size:0.8rem;margin-top:6px' }, 'Clavier : Z/W avancer · S reculer · Q/E pivoter · A/D pas de côté · Espace fouiller · M carte · I équipe · L huile · Échap menu. Tactile : glisser sur la vue pour avancer ou pivoter.'),
  );
}

/** Options : graphismes, sons, vitesse des combats. */
export function optionsModal(root: HTMLElement, st: Settings, apply: (s: Settings) => void, onClose: () => void = () => {}): void {
  const m = modal(root, 'Options', { onClose });
  const grid = h('div.opts');
  const q = h('select', { style: 'background:var(--ink-3);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:6px' });
  for (const [v, l] of [['auto', 'Automatique'], ['basse', 'Basse (vieux téléphones)'], ['moyenne', 'Moyenne'], ['haute', 'Haute']]) q.append(h('option', { value: v, selected: st.quality === v }, l));
  q.addEventListener('change', () => apply({ ...st, quality: q.value as Settings['quality'] }));
  const range = (val: number, min: number, max: number, step: number, set: (v: number) => void): HTMLInputElement => {
    const r = h('input', { type: 'range', min, max, step, value: val });
    r.addEventListener('input', () => set(Number(r.value)));
    return r;
  };
  grid.append(
    h('span', {}, 'Qualité graphique'),
    q,
    h('span', {}, 'Effets sonores'),
    range(st.sfx, 0, 1, 0.05, (v) => apply({ ...st, sfx: (st.sfx = v) })),
    h('span', {}, 'Ambiance'),
    range(st.music, 0, 1, 0.05, (v) => apply({ ...st, music: (st.music = v) })),
    h('span', {}, 'Vitesse des combats'),
    range(st.battleSpeed, 0.5, 3, 0.25, (v) => apply({ ...st, battleSpeed: (st.battleSpeed = v) })),
  );
  const smooth = h('input', { type: 'checkbox', checked: st.smoothMoves });
  smooth.addEventListener('change', () => apply({ ...st, smoothMoves: (st.smoothMoves = smooth.checked) }));
  grid.append(h('span', {}, 'Déplacements animés'), smooth);
  m.body.append(grid, h('div.faint', { style: 'font-size:0.8rem;margin-top:10px' }, 'La qualité graphique s’applique au prochain chargement de l’étage.'));
}

/** Prologue et épilogue. */
export function storyScreen(root: HTMLElement, kind: 'intro' | 'ending', onDone: () => void): void {
  const texts =
    kind === 'intro'
      ? [
          'Depuis trois siècles, la Lanterne Noire brûlait au fond du Puits de Morne, et sa flamme retenait ce qui dort en dessous.',
          'Il y a un mois, elle s’est éteinte. Depuis, les galeries remontent la nuit : des choses aux yeux pâles grattent à la grille du monte-charge.',
          'Ses quatre mèches ont été emportées par les gardiens des profondeurs. Retrouvez-les. Rallumez la Lanterne.',
          'Gardez votre propre lanterne allumée. Dans le Puits, l’obscurité n’est jamais vide.',
        ]
      : [
          'La quatrième mèche s’embrase entre vos doigts. Une lumière noire, plus vieille que Morne, remplit la caverne.',
          'Le Dévoreur recule dans la roche en hurlant. Les galeries se taisent, une à une.',
          'À Morne, les cloches sonnent jusqu’à l’aube. On parlera longtemps de votre Compagnie.',
          'Mais sous la Lanterne, le Puits continue de descendre. L’Abîme s’est ouvert, et il n’a pas de fond.',
        ];
  let i = 0;
  const p = h('p', { style: 'font-size:1.25rem;line-height:1.6;max-width:640px;text-align:center;text-shadow:0 2px 8px #000;min-height:6em' });
  const next = h('button.btn', { 'data-btn': 'story-next' }, 'Suite');
  const el = h('div.screen.story', { style: 'z-index:30;background:#050406' }, backdrop(kind === 'intro' ? 'title' : 'ending'), h('div.col', { style: 'position:relative;align-items:center;padding:24px' }, h('h1', { class: 'logo', style: 'font-size:clamp(1.6rem,5vw,3rem)' }, kind === 'intro' ? 'Prologue' : 'Épilogue'), p, next));
  const show = (): void => {
    p.textContent = texts[i] ?? '';
    p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
    next.textContent = i === texts.length - 1 ? (kind === 'intro' ? 'Entrer dans Morne' : 'Continuer') : 'Suite';
  };
  const adv = (): void => {
    i += 1;
    if (i >= texts.length) {
      el.remove();
      document.removeEventListener('keydown', key, true);
      onDone();
    } else show();
  };
  const key = (e: KeyboardEvent): void => {
    if (['Enter', 'Space', 'Escape'].includes(e.code)) {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') i = texts.length - 1;
      adv();
    }
  };
  next.addEventListener('click', adv);
  document.addEventListener('keydown', key, true);
  root.append(el);
  show();
}
