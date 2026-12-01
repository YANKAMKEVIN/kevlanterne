import { RARITY_NAMES } from '../data/items';
import { CLASSES } from '../data/classes';
import { skill as skillDef } from '../data/skills';
import type { Battle } from '../core/battleCore';
import type { BattleOutcome } from '../core/battleFlow';
import { resultLines } from '../core/praise';
import { isDark } from '../core/state';
import type { GameState } from '../core/types';
import { audio } from '../audio/audio';
import { fmt, h, modal } from './dom';
import { itemLine } from './partyUi';

/** Entrée ou Espace valident la fenêtre (bouton Continuer / Prendre). */
export function enterCloses(e: KeyboardEvent, close: () => void): void {
  if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
    e.preventDefault();
    close();
  }
}

/**
 * Récapitulatif de fin de combat. Victoire : un titre qui change, une phrase
 * qui nomme la performance, les gains, puis la prochaine récompense, chaque
 * élément arrivant 0,3 s après le précédent. Défaite : courte, elle dit
 * pourquoi et ramène à Morne en un toucher.
 */
export function resultsCard(root: HTMLElement, s: GameState, o: BattleOutcome, onClose: () => void, battle: Battle | null = null): void {
  if (o.result === 'fled') return onClose();
  const win = o.result === 'win';
  const lines = resultLines(o, battle, { party: s.party, wicks: s.wicks, dark: isDark(s), battleNo: s.stats.battles });
  const m = modal(root, lines.title, { onClose, onKey: enterCloses, cls: win ? 'result-win' : 'result-lose' });
  const queue: HTMLElement[] = [];
  const add = (el: HTMLElement): void => {
    el.classList.add('cascade');
    el.style.setProperty('--i', String(queue.length));
    queue.push(el);
    m.body.append(el);
  };
  add(h('p.lead', { 'data-praise': 'lead' }, lines.lead));
  if (!win) {
    add(h('p.dim', {}, `Des mineurs de Morne vous ramènent au village. Or perdu : ${fmt(-o.gold)}.`));
  } else {
    add(h('div.row', { style: 'flex-wrap:wrap' }, h('span.chip', {}, 'Expérience ', h('b', {}, `+${fmt(o.xp)}`)), h('span.chip', {}, 'Or ', h('b', {}, `+${fmt(o.gold)}`)), o.shards ? h('span.chip', {}, 'Éclats ', h('b', {}, `+${o.shards}`)) : null));
    for (const lu of o.levelUps) {
      const hero = s.party.find((x) => x.id === lu.hero);
      if (!hero) continue;
      add(h('div.item', {}, h('div', {}, h('div.nm', { style: `color:${CLASSES[hero.cls].color}` }, `${hero.name} atteint le niveau ${lu.level} !`), lu.learned.length ? h('div.bon', {}, `Nouvelle compétence : ${lu.learned.map((id) => skillDef(id).name).join(', ')}`) : null)));
    }
    if (o.levelUps.length) audio.play('level');
    if (o.items.length) {
      add(h('h3', {}, 'Butin'));
      for (const it of o.items) add(itemLine(it, [h('span.faint', {}, RARITY_NAMES[it.rarity] ?? '')]));
      if (o.items.some((it) => it.rarity >= 3)) audio.play('chest');
    }
    if (o.wick) add(h('p', { style: 'color:var(--gold-hi);font-family:var(--font-title)' }, `Mèche de la Lanterne Noire retrouvée (${o.wick}/4) !`));
    if (lines.next) add(h('p.next-reward', { 'data-praise': 'next' }, lines.next));
  }
  const ok = h('button.btn.primary', { onclick: () => m.close(), 'data-btn': 'results-ok' }, win ? 'Continuer' : 'Retour à Morne');
  add(h('div.row', { style: 'margin-top:10px' }, h('div.spacer'), ok));
  ok.focus();
}
