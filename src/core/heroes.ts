import { CLASSES, MAX_LEVEL } from '../data/classes';
import type { BonusKey, ClassId, Hero, Slot, StatKey } from './types';
import { itemBonuses } from './items';

export interface Derived {
  for: number;
  agi: number;
  int: number;
  esp: number;
  end: number;
  maxHp: number;
  maxMp: number;
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
  crit: number;
  vol: number;
  regen: number;
  lueur: number;
  resist: { feu: number; givre: number; ombre: number; poison: number };
}

export const SLOTS: Slot[] = ['arme', 'armure', 'tete', 'acc'];
const STAT_KEYS: StatKey[] = ['for', 'agi', 'int', 'esp', 'end'];

export function xpForLevel(level: number): number {
  return Math.round(24 * Math.pow(level, 2.15));
}

export function createHero(id: number, name: string, cls: ClassId): Hero {
  const def = CLASSES[cls];
  const h: Hero = { id, name, cls, level: 1, xp: 0, hp: 1, mp: 1, row: def.row, equip: {} };
  const d = derive(h);
  h.hp = d.maxHp;
  h.mp = d.maxMp;
  return h;
}

/** Somme des bonus de tout l’équipement porté. */
export function equipBonuses(h: Hero): Partial<Record<BonusKey, number>> {
  const out: Partial<Record<BonusKey, number>> = {};
  for (const s of SLOTS) {
    const it = h.equip[s];
    if (!it) continue;
    for (const [k, v] of Object.entries(itemBonuses(it)) as [BonusKey, number][]) out[k] = (out[k] ?? 0) + v;
  }
  return out;
}

export function derive(h: Hero): Derived {
  const def = CLASSES[h.cls];
  const b = equipBonuses(h);
  const L = h.level - 1;
  const st = {} as Record<StatKey, number>;
  for (const k of STAT_KEYS) st[k] = Math.round(def.base[k] + def.growth[k] * L + (b[k] ?? 0));
  const maxHp = Math.round(def.hp0 + def.hpG * L + st.end * 2 + (b.pv ?? 0));
  const maxMp = Math.round(def.mp0 + def.mpG * L + st[def.mpStat] * 0.6 + (b.fe ?? 0));
  const cap = (x: number) => Math.min(75, Math.max(0, x));
  return {
    ...st,
    maxHp,
    maxMp,
    atk: Math.round(st.for * 1.2 + (b.atk ?? 0) + 2),
    mag: Math.round(st.int * 1.25 + st.esp * 0.35 + (b.mag ?? 0)),
    def: Math.round(st.end * 0.55 + (b.def ?? 0)),
    res: Math.round(st.esp * 0.5 + st.int * 0.2 + (b.res ?? 0)),
    spd: Math.round(st.agi + (b.spd ?? 0)),
    crit: Math.min(60, 4 + st.agi * 0.25 + (b.crit ?? 0)),
    vol: Math.min(30, b.vol ?? 0),
    regen: b.regen ?? 0,
    lueur: Math.min(60, b.lueur ?? 0),
    resist: { feu: cap(b.resFeu ?? 0), givre: cap(b.resGivre ?? 0), ombre: cap(b.resOmbre ?? 0), poison: cap(b.resPoison ?? 0) },
  };
}

/** Compétences connues au niveau actuel. */
export function knownSkills(h: Hero): string[] {
  return CLASSES[h.cls].skills.filter(([lvl]) => lvl <= h.level).map(([, id]) => id);
}

export interface LevelUp {
  hero: number;
  level: number;
  learned: string[];
}

/** Ajoute de l’XP et applique les montées de niveau (PV/FE complétés du gain). */
export function gainXp(h: Hero, amount: number): LevelUp[] {
  const ups: LevelUp[] = [];
  if (h.hp <= 0) return ups;
  h.xp += Math.max(0, Math.round(amount));
  while (h.level < MAX_LEVEL && h.xp >= xpForLevel(h.level)) {
    const before = derive(h);
    const known = new Set(knownSkills(h));
    h.xp -= xpForLevel(h.level);
    h.level += 1;
    const after = derive(h);
    h.hp = Math.min(after.maxHp, h.hp + (after.maxHp - before.maxHp));
    h.mp = Math.min(after.maxMp, h.mp + (after.maxMp - before.maxMp));
    ups.push({ hero: h.id, level: h.level, learned: knownSkills(h).filter((s) => !known.has(s)) });
  }
  if (h.level >= MAX_LEVEL) h.xp = 0;
  return ups;
}

export function clampVitals(h: Hero): void {
  const d = derive(h);
  h.hp = Math.max(0, Math.min(d.maxHp, Math.round(h.hp)));
  h.mp = Math.max(0, Math.min(d.maxMp, Math.round(h.mp)));
}

export const alive = (h: Hero): boolean => h.hp > 0;
