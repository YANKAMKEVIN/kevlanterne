import { CLASSES, CLASS_IDS, defaultPicks } from '../data/classes';
import { DIFFICULTY } from '../core/fighter';
import { readSlot, SLOT_COUNT, type Store } from '../core/save';
import type { ClassId, Difficulty } from '../core/types';
import { audio } from '../audio/audio';
import { backdrop } from './art';
import { append, clear, h, modal } from './dom';
import { crest } from './heroCard';
import { keepFocus } from './focus';
import { VERSION } from '../native/version';

export interface TitleHandlers {
  continue: (slot: number) => void;
  /** Départ rapide d’un nouveau joueur, sans création ni prologue. */
  play: () => void;
  newGame: (slot: number) => void;
  options: () => void;
}

/** Le verbe du jeu : on ne « joue » pas, on allume la lanterne (et on la rallume quand une partie attend). */
export const VERBE = { nouveau: 'Allumer', reprise: 'Rallumer' } as const;

/**
 * Écran titre : une planche gravée (filet, numéro de planche, signature), le titre en
 * gothique dans le coin, et une seule grosse commande sous le pouce : la lanterne à
 * allumer (« Allumer » pour un nouveau joueur, « Rallumer » sinon). Elle porte la flamme
 * de l’écran, sur laquelle le halo vient se poser ; le reste est en lanternes sourdes.
 */
export function titleScreen(store: Store, lastSlot: number, hd: TitleHandlers): HTMLElement {
  const slots = Array.from({ length: SLOT_COUNT }, (_, i) => readSlot(store, i));
  const last = slots[lastSlot]?.file ? lastSlot : slots.findIndex((x) => x.file);
  const main =
    last >= 0
      ? h('button.btn.primary.cta', { onclick: () => (audio.unlock(), hd.continue(last)), 'data-btn': 'continue', 'data-halo': '1' }, VERBE.reprise)
      : h('button.btn.primary.cta', { onclick: () => (audio.unlock(), hd.play()), 'data-btn': 'play', 'data-halo': '1' }, VERBE.nouveau);
  const more = h('div.menu-more');
  const el = h(
    'div.screen.title-screen',
    {},
    backdrop('title'),
    h('div.planche', { 'aria-hidden': 'true' }, h('span.planche-no', {}, 'Pl. I'), h('span.planche-sig', {}, 'Morne, del. et sculp.')),
    h('div.title-block', {}, h('div.logo', {}, 'Lanterne Noire', h('small', {}, 'Les Profondeurs de Morne'))),
    h('div.menu', {}, main, more),
    h('div.version', {}, `v${VERSION}`),
  );
  append(more, [
    h('button.btn.ghost', { onclick: () => (audio.unlock(), pickSlot(el, store, 'new', hd)), 'data-btn': 'new' }, 'Nouvelle partie'),
    slots.some((x) => x.file) ? h('button.btn.ghost', { onclick: () => (audio.unlock(), pickSlot(el, store, 'load', hd)), 'data-btn': 'load' }, 'Charger') : null,
    h('button.btn.ghost', { onclick: () => (audio.unlock(), hd.options()) }, 'Options'),
  ]);
  return el;
}

/** Choix d’un emplacement de sauvegarde. */
function pickSlot(root: HTMLElement, store: Store, mode: 'new' | 'load', hd: TitleHandlers): void {
  const m = modal(root, mode === 'new' ? 'Nouvelle partie — emplacement' : 'Charger une partie');
  const list = h('div.items.slots-list');
  for (let i = 0; i < SLOT_COUNT; i++) {
    const info = readSlot(store, i);
    const g = info.file?.game;
    const desc = g
      ? `${g.party.map((p) => p.name).join(', ')} · niveau ${Math.round(g.party.reduce((a, p) => a + p.level, 0) / g.party.length)} · étage ${g.maxFloor} · ${Math.floor(g.stats.playTime / 3600)} h ${String(Math.floor((g.stats.playTime % 3600) / 60)).padStart(2, '0')}`
      : info.error
        ? `Sauvegarde illisible (${info.error})`
        : 'Emplacement libre';
    if (mode === 'load' && !g) continue;
    list.append(
      h(
        'button.item.slot-choice',
        {
          type: 'button',
          onclick: () => {
            if (mode === 'new' && g && !window.confirm('Écraser cette sauvegarde ?')) return;
            m.close();
            if (mode === 'new') hd.newGame(i);
            else hd.continue(i);
          },
          'data-slot': i,
        },
        h('div', {}, h('div.nm', {}, `Emplacement ${i + 1}${info.restored ? ' (copie de secours)' : ''}`), h('div.bon', {}, desc)),
        h('div.spacer'),
        info.file ? h('span.faint', {}, new Date(info.file.savedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })) : null,
      ),
    );
  }
  m.body.append(list);
}

export interface CreateResult {
  party: { cls: ClassId; name: string }[];
  difficulty: Difficulty;
}

const DIFF_TEXT: Record<Difficulty, string> = {
  conte: 'Monstres affaiblis, butin plus généreux. Pour profiter de l’histoire.',
  normal: 'L’équilibre voulu : chaque étage se mérite.',
  cruel: 'Monstres coriaces et avares. La mort rôde à chaque intersection.',
};

/** Création de la Compagnie : quatre héros, six classes, difficulté. */
export function createScreen(onDone: (r: CreateResult) => void, onBack: () => void): HTMLElement {
  const picks: { cls: ClassId; name: string }[] = defaultPicks();
  let sel = 0;
  let diff: Difficulty = 'normal';
  const wrap = h('div.create.panel.ornate');
  const el = h('div.screen', {}, backdrop('title'), h('div.overlay', {}, wrap));

  const render = (): void => keepFocus(wrap, draw);
  const draw = (): void => {
    clear(wrap);
    const slots = h('div.slots');
    picks.forEach((p, i) => {
      const input = h('input', { value: p.name, maxlength: 14, 'aria-label': `Nom du héros ${i + 1}` });
      input.addEventListener('input', () => (p.name = input.value));
      input.addEventListener('focus', () => {
        if (sel !== i) {
          sel = i;
          wrap.querySelectorAll('.slot').forEach((s, k) => s.classList.toggle('sel', k === i));
        }
      });
      slots.append(
        h(
          'div.slot',
          { class: i === sel ? 'sel' : '', onclick: () => ((sel = i), render()), 'data-slot': i },
          crest(p.cls, true),
          h('b', {}, CLASSES[p.cls].name),
          input,
          h('span.faint', { style: 'font-size:0.75rem' }, CLASSES[p.cls].row === 'front' ? 'Rang avant' : 'Rang arrière'),
        ),
      );
    });
    const classes = h('div.classes');
    for (const id of CLASS_IDS) {
      const c = CLASSES[id];
      classes.append(
        h(
          'button.cls',
          {
            class: picks[sel]?.cls === id ? 'on' : '',
            onclick: () => {
              const p = picks[sel];
              if (!p) return;
              const wasDefault = Object.values(CLASSES).some((k) => k.names.includes(p.name));
              p.cls = id;
              if (wasDefault) p.name = c.names.find((n) => !picks.some((q) => q.name === n)) ?? c.names[0] ?? c.name;
              audio.play('click');
              render();
            },
            'data-cls': id,
          },
          crest(id),
          h('div', {}, h('b', {}, c.name), h('div.faint', { style: 'font-size:0.78rem' }, c.role), h('p', {}, c.desc)),
        ),
      );
    }
    const diffs = h('div.diff');
    for (const d of ['conte', 'normal', 'cruel'] as Difficulty[]) diffs.append(h('button.tab', { class: d === diff ? 'on' : '', onclick: () => ((diff = d), render()), title: DIFF_TEXT[d] }, DIFFICULTY[d].label.split(' — ')[0]));
    const healer = picks.some((p) => p.cls === 'lumen');
    append(wrap, [
      h('div.row', {}, h('h2', {}, 'La Compagnie'), h('div.spacer'), h('button.btn.ghost.small', { onclick: onBack }, 'Retour')),
      h('p.dim', { style: 'margin:6px 0 14px' }, 'Quatre aventuriers descendront dans le Puits de Morne pour rallumer la Lanterne Noire. Choisissez un emplacement, puis sa classe.'),
      slots,
      h('div.sep'),
      classes,
      h('div.sep'),
      h('div.row', { style: 'flex-wrap:wrap' }, h('h3', {}, 'Difficulté'), diffs, h('span.dim', { style: 'font-size:0.85rem' }, DIFF_TEXT[diff])),
      !healer ? h('p', { style: 'color:var(--bad);font-size:0.88rem;margin:8px 0 0' }, 'Sans Lumen, votre équipe dépendra des fioles de soin. C’est jouable, mais plus rude.') : null,
      h(
        'div.row',
        { style: 'margin-top:14px' },
        h('div.spacer'),
        h(
          'button.btn.primary',
          {
            onclick: () => {
              picks.forEach((p, i) => (p.name = p.name.trim().slice(0, 14) || `Héros ${i + 1}`));
              onDone({ party: picks.map((p) => ({ ...p })), difficulty: diff });
            },
            'data-btn': 'start',
          },
          'Descendre dans le Puits',
        ),
      ),
    ]);
  };
  render();
  return el;
}
