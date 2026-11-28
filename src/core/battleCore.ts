import type { Fighter } from './fighter';
import { hasStatus } from './fighter';
import type { Rng } from './rng';
import type { ConsumableId, Elem } from './types';

/* Types du combat et application des dégâts, partagés par les compétences et les objets. */

export type Command =
  | { actor: string; kind: 'skill'; skill: string; target?: string }
  | { actor: string; kind: 'defend' }
  | { actor: string; kind: 'item'; item: ConsumableId; target?: string };

export type BattleEvent =
  | { t: 'act'; actor: string; label: string; skill?: string }
  | { t: 'dmg'; target: string; amount: number; crit: boolean; weak: boolean; resist: boolean; elem: Elem; absorbed: number }
  | { t: 'heal'; target: string; amount: number }
  | { t: 'mp'; target: string; amount: number }
  | { t: 'miss'; target: string }
  | { t: 'status'; target: string; status: string; on: boolean }
  | { t: 'ko'; target: string }
  | { t: 'revive'; target: string }
  | { t: 'text'; msg: string }
  | { t: 'flee'; ok: boolean }
  | { t: 'gold'; amount: number }
  | { t: 'end'; result: 'win' | 'lose' | 'fled' };

export interface Battle {
  fighters: Fighter[];
  round: number;
  result: null | 'win' | 'lose' | 'fled';
  boss: boolean;
  canFlee: boolean;
  ambush: 'heroes' | 'foes' | null;
  goldStolen: number;
  encounter: string;
}

export interface BattleCtx {
  rng: Rng;
  /** Consomme un objet si disponible. */
  useItem: (id: ConsumableId) => boolean;
  /** Dépense de la lueur si disponible. */
  spendLueur: (n: number) => boolean;
  /** Lanterne éteinte : malus de précision pour l’équipe. */
  dark: boolean;
}

/** Inflige des dégâts (bouclier, réveil, K.-O., rage des gardiens) et renvoie le montant subi. */
export function applyDamage(_b: Battle, ev: BattleEvent[], d: Fighter, raw: number, elem: Elem, crit: boolean, weak: boolean, resist: boolean): number {
  let amount = Math.max(1, Math.round(raw));
  let absorbed = 0;
  const shield = hasStatus(d, 'bouclier');
  if (shield) {
    absorbed = Math.min(shield.power, amount);
    shield.power -= absorbed;
    amount -= absorbed;
    if (shield.power <= 0) {
      d.statuses = d.statuses.filter((s) => s !== shield);
      ev.push({ t: 'status', target: d.key, status: 'bouclier', on: false });
    }
  }
  d.hp = Math.max(0, d.hp - amount);
  ev.push({ t: 'dmg', target: d.key, amount, crit, weak, resist, elem, absorbed });
  if (hasStatus(d, 'sommeil') && amount > 0) {
    d.statuses = d.statuses.filter((s) => s.id !== 'sommeil');
    ev.push({ t: 'status', target: d.key, status: 'sommeil', on: false });
  }
  if (d.hp <= 0) {
    d.statuses = [];
    ev.push({ t: 'ko', target: d.key });
  } else if (d.boss && !d.enraged && d.hp < d.maxHp * 0.5) {
    d.enraged = true;
    ev.push({ t: 'text', msg: `${d.name} entre dans une rage terrible !` });
  }
  return amount;
}
