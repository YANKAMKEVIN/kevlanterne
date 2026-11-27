import { CLASSES } from '../data/classes';
import { AFFIXES, AFFIX_BY_KEY, BASES, BASE_BY_ID, MATERIALS, MAX_TIER, UNIQUE_BY_ID, type BaseDef } from '../data/items';
import type { Rng } from './rng';
import type { Affix, BonusKey, Hero, Item, Rarity } from './types';

export const MAX_PLUS = 5;

export function baseOf(it: Item): BaseDef {
  const b = BASE_BY_ID[it.base];
  if (!b) throw new Error(`Base inconnue : ${it.base}`);
  return b;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Bonus effectifs d’un objet (base + affûtage + affixes). */
export function itemBonuses(it: Item): Partial<Record<BonusKey, number>> {
  const b = baseOf(it);
  const out: Partial<Record<BonusKey, number>> = {};
  const plusMul = 1 + it.plus * 0.12;
  for (const [k, [v0, per]] of Object.entries(b.stats) as [BonusKey, [number, number]][]) {
    out[k] = r1((v0 + per * (it.tier - 1)) * plusMul);
  }
  for (const a of it.affixes) out[a.k] = r1((out[a.k] ?? 0) + a.v);
  return out;
}

export function rarityAffixCount(r: Rarity): number {
  return [0, 1, 2, 3, 4][r] ?? 0;
}

export function rollRarity(rng: Rng, luck = 0): Rarity {
  const w = [60, 26 + luck * 4, 10 + luck * 4, 3.2 + luck * 2, 0.6 + luck];
  return rng.weighted([0, 1, 2, 3, 4] as Rarity[], w);
}

function rollAffixValue(rng: Rng, k: BonusKey, tier: number, rarity: Rarity): number {
  const a = AFFIX_BY_KEY[k];
  if (!a) return 0;
  const v = (a.base + a.per * (tier - 1)) * rng.spread(0.25) * (1 + rarity * 0.08);
  return Math.max(1, Math.round(v));
}

export function makeName(base: BaseDef, tier: number, affixes: Affix[]): string {
  const mat = (MATERIALS[Math.min(MAX_TIER, tier) - 1] ?? 'Fer').toLowerCase();
  const of = /^[aeiouéèêâ]/i.test(mat) ? 'd’' : 'de ';
  const first = affixes[0];
  const suffix = first ? ` ${AFFIX_BY_KEY[first.k]?.suffix ?? ''}` : '';
  return `${base.name} ${of}${mat}${suffix}`.trim();
}

/** Crée un objet aléatoire d’un palier donné. */
export function rollItem(rng: Rng, uid: number, tier: number, opts: { rarity?: Rarity; luck?: number; base?: string } = {}): Item {
  const t = Math.max(1, Math.min(MAX_TIER, Math.round(tier)));
  const base = opts.base ? BASE_BY_ID[opts.base] ?? rng.pick(BASES) : rng.pick(BASES);
  const rarity = opts.rarity ?? rollRarity(rng, opts.luck ?? 0);
  const pool = AFFIXES.filter((a) => !a.slots || a.slots.includes(base.slot));
  const affixes: Affix[] = [];
  const n = rarityAffixCount(rarity);
  for (let i = 0; i < n && pool.length; i++) {
    const a = rng.pick(pool.filter((p) => !affixes.some((x) => x.k === p.k)));
    affixes.push({ k: a.k, v: rollAffixValue(rng, a.k, t, rarity) });
  }
  return { uid, base: base.id, tier: t, rarity, affixes, plus: 0, name: makeName(base, t, affixes) };
}

export function makeUnique(uid: number, uniqueId: string): Item {
  const u = UNIQUE_BY_ID[uniqueId];
  if (!u) throw new Error(`Unique inconnu : ${uniqueId}`);
  return { uid, base: u.base, tier: u.tier, rarity: 4, affixes: u.affixes.map(([k, v]) => ({ k, v })), plus: 0, unique: u.id, name: u.name };
}

/** Objet de base sans affixe (boutique, équipement de départ). */
export function plainItem(uid: number, base: string, tier: number): Item {
  const b = BASE_BY_ID[base];
  if (!b) throw new Error(`Base inconnue : ${base}`);
  return { uid, base, tier, rarity: 0, affixes: [], plus: 0, name: makeName(b, tier, []) };
}

export function canEquip(h: Hero, it: Item): boolean {
  const b = baseOf(it);
  const def = CLASSES[h.cls];
  if (b.weapon && !def.weapons.includes(b.weapon)) return false;
  if (b.armor && b.slot === 'armure' && !def.armors.includes(b.armor)) return false;
  if (b.armor && b.slot === 'tete' && !def.armors.includes(b.armor)) return false;
  return true;
}

/** Valeur marchande (achat). La revente rapporte un quart. */
export function itemValue(it: Item): number {
  const mult = [1, 1.8, 3.2, 6, 12][it.rarity] ?? 1;
  return Math.round((20 + 34 * Math.pow(it.tier, 1.7)) * mult * (1 + it.plus * 0.35));
}
export const sellValue = (it: Item): number => Math.max(1, Math.round(itemValue(it) / 4));

export function upgradeCost(it: Item): number {
  return Math.round((60 + 40 * it.tier * it.tier) * (it.plus + 1) * (1 + it.rarity * 0.25));
}

/** Poids des statistiques selon la classe, pour comparer deux objets. */
const STAT_WEIGHTS: Record<string, Partial<Record<BonusKey, number>>> = {
  lame: { for: 2.2, atk: 1.8, crit: 0.8, end: 1, def: 0.8, pv: 0.12, agi: 0.6, spd: 0.6, vol: 1 },
  gardien: { end: 2, def: 1.4, pv: 0.18, for: 1.2, atk: 1.0, res: 0.8, esp: 0.6 },
  rodeuse: { agi: 2.2, atk: 1.8, crit: 1.2, spd: 0.8, for: 1, def: 0.6, pv: 0.1 },
  lumen: { esp: 2.2, mag: 1.2, fe: 0.4, regen: 2, res: 0.8, def: 0.7, pv: 0.12, end: 0.8 },
  arcaniste: { int: 2.2, mag: 1.9, fe: 0.4, regen: 2, res: 0.6, def: 0.5, pv: 0.1, spd: 0.4 },
  cendreur: { int: 2, mag: 1.8, fe: 0.35, agi: 0.8, regen: 1.5, def: 0.6, pv: 0.12, res: 0.6 },
};

export function itemScore(h: Hero, it: Item): number {
  const w = STAT_WEIGHTS[h.cls] ?? {};
  let s = 0;
  for (const [k, v] of Object.entries(itemBonuses(it)) as [BonusKey, number][]) s += v * (w[k] ?? 0.25);
  return Math.round(s * 10) / 10;
}

export function describeBonuses(it: Item): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(itemBonuses(it)) as [BonusKey, number][]) {
    const a = AFFIX_BY_KEY[k];
    const label = a?.label ?? k.toUpperCase();
    const n = Math.round(v);
    if (n === 0) continue;
    out.push(`${n > 0 ? '+' : ''}${n}${a?.pct ? ' %' : ''} ${label.replace(' %', '')}`);
  }
  return out;
}
