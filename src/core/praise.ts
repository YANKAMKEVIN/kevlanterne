import { MAX_LEVEL } from '../data/classes';
import type { Battle } from './battleCore';
import type { BattleOutcome } from './battleFlow';
import { xpForLevel } from './heroes';
import type { Hero } from './types';

/** Titres de la carte de victoire : ils changent d’un combat à l’autre. */
export const WIN_TITLES = [
  'Victoire',
  'Le Puits recule',
  'La lueur tient bon',
  'Belle passe d’armes',
  'Les ombres se taisent',
  'Compagnie triomphante',
  'Galerie libérée',
  'Lames encore chaudes',
] as const;
export const BOSS_TITLE = 'Gardien terrassé';
export const LOSE_TITLE = 'La Compagnie est tombée';

/** Titre de victoire, tiré du numéro du combat (même combat, même titre ; deux combats de suite, deux titres). */
export function victoryTitle(battleNo: number, boss = false): string {
  if (boss) return BOSS_TITLE;
  return WIN_TITLES[Math.abs(Math.trunc(battleNo)) % WIN_TITLES.length] ?? 'Victoire';
}

const pl = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Noms des adversaires, regroupés : « 2 × Rat de saumure, Crabe ». */
export function foeNames(b: Battle, alive?: boolean): string {
  const count = new Map<string, number>();
  for (const f of b.fighters) if (f.side === 'foe' && (alive === undefined || f.hp > 0 === alive)) count.set(f.name, (count.get(f.name) ?? 0) + 1);
  return [...count].map(([n, k]) => (k > 1 ? `${k} × ${n}` : n)).join(', ');
}

/** Une phrase qui nomme ce que la Compagnie vient de faire. */
export function performanceLine(b: Battle): string {
  const foes = b.fighters.filter((f) => f.side === 'foe');
  const down = b.fighters.filter((f) => f.side === 'hero' && f.hp <= 0).length;
  const rounds = pl(Math.max(1, b.round), 'tour', 'tours');
  const boss = foes.find((f) => f.boss);
  const head = boss ? `${boss.name} vaincu en ${rounds}` : `${pl(foes.length, 'ennemi vaincu', 'ennemis vaincus')} en ${rounds}`;
  const ambush = b.ambush === 'foes' ? ', malgré l’embuscade' : '';
  if (down === 0) return `${head}${ambush}, sans un seul héros à terre.`;
  return `${head}${ambush}, avec ${pl(down, 'héros', 'héros')} à terre.`;
}

/** Pourquoi la Compagnie est tombée, en une ou deux phrases courtes. */
export function defeatReason(b: Battle, dark: boolean): string {
  const standing = foeNames(b, true) || foeNames(b);
  const why = `Encore debout face à vous : ${standing}.`;
  if (dark) return `${why} La lanterne était éteinte : dans le noir, vos coups portaient moins.`;
  if (b.ambush === 'foes') return `${why} L’embuscade leur a donné l’avantage.`;
  return `${why} Reprenez des forces à l’auberge et renforcez l’équipement avant de redescendre.`;
}

/** La prochaine récompense en vue : le héros le plus proche de son prochain niveau, sinon les mèches. */
export function nextReward(party: Hero[], wicks: number): string {
  let best: { h: Hero; missing: number } | null = null;
  for (const h of party) {
    if (h.level >= MAX_LEVEL) continue;
    const missing = Math.max(1, xpForLevel(h.level) - h.xp);
    if (!best || missing < best.missing) best = { h, missing };
  }
  if (best) return `Prochain palier : ${best.h.name} atteint le niveau ${best.h.level + 1} dans ${best.missing} XP.`;
  return wicks < 4 ? `Prochain palier : la mèche ${wicks + 1} sur 4 attend plus bas.` : 'La Lanterne brûle : l’Abîme vous attend.';
}

/** Ce que la carte de résultat doit savoir de la partie. */
export interface ResultCtx {
  party: Hero[];
  wicks: number;
  dark: boolean;
  /** Numéro du combat (stats.battles) : fait varier le titre. */
  battleNo: number;
}

/** Lignes de la carte de résultat, dans l’ordre d’apparition (la récompense à venir en dernier). */
export function resultLines(o: BattleOutcome, b: Battle | null, c: ResultCtx): { title: string; lead: string; next: string | null } {
  if (o.result === 'lose') return { title: LOSE_TITLE, lead: b ? defeatReason(b, c.dark) : 'Toute la Compagnie est à terre.', next: null };
  return { title: victoryTitle(c.battleNo, !!b?.boss), lead: b ? performanceLine(b) : 'Le combat est gagné.', next: nextReward(c.party, c.wicks) };
}
