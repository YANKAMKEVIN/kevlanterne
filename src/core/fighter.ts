import { CLASSES } from '../data/classes';
import { monster as monsterDef } from '../data/monsters';
import { derive, knownSkills } from './heroes';
import type { Difficulty, Elem, Hero, Row, Status, StatusId } from './types';

/** Combattant de l’un ou l’autre camp, tel que vu par le moteur de combat. */
export interface Fighter {
  key: string;
  side: 'hero' | 'foe';
  name: string;
  heroIdx: number;
  monsterId: string;
  level: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
  crit: number;
  vol: number;
  regen: number;
  /** Multiplicateur de dégâts reçus par élément (1 = neutre). */
  elem: Partial<Record<Elem, number>>;
  row: Row;
  statuses: Status[];
  undead: boolean;
  skills: [string, number][];
  boss: boolean;
  elite: boolean;
  enraged: boolean;
  defending: boolean;
  xp: number;
  gold: number;
  ranged: boolean;
}

export function heroFighter(h: Hero, idx: number): Fighter {
  const d = derive(h);
  const w = h.equip.arme;
  const ranged = w ? w.base === 'arc' : false;
  return {
    key: `h${idx}`,
    side: 'hero',
    name: h.name,
    heroIdx: idx,
    monsterId: '',
    level: h.level,
    hp: h.hp,
    maxHp: d.maxHp,
    mp: h.mp,
    maxMp: d.maxMp,
    atk: d.atk,
    mag: d.mag,
    def: d.def,
    res: d.res,
    spd: d.spd,
    crit: d.crit,
    vol: d.vol,
    regen: d.regen,
    elem: {
      feu: 1 - d.resist.feu / 100,
      givre: 1 - d.resist.givre / 100,
      ombre: 1 - d.resist.ombre / 100,
      poison: 1 - d.resist.poison / 100,
    },
    row: h.row,
    statuses: [],
    undead: false,
    skills: ['attaque', ...knownSkills(h)].map((s) => [s, 1] as [string, number]),
    boss: false,
    elite: false,
    enraged: false,
    defending: false,
    xp: 0,
    gold: 0,
    ranged: ranged || CLASSES[h.cls].row === 'back',
  };
}

export const DIFFICULTY: Record<Difficulty, { hp: number; atk: number; xp: number; gold: number; label: string }> = {
  conte: { hp: 0.75, atk: 0.72, xp: 1.15, gold: 1.15, label: 'Conte — pour profiter de l’histoire' },
  normal: { hp: 1, atk: 1, xp: 1, gold: 1, label: 'Normal — l’expérience prévue' },
  cruel: { hp: 1.3, atk: 1.22, xp: 1.0, gold: 0.9, label: 'Cruel — pour les vétérans des donjons' },
};

export function monsterStats(level: number) {
  return {
    hp: 18 + 10 * level + 0.6 * level * level,
    atk: 7 + 3.0 * level,
    mag: 7 + 3.0 * level,
    def: 3 + 1.7 * level,
    res: 3 + 1.7 * level,
    spd: 7 + 1.3 * level,
  };
}

export function foeFighter(id: string, idx: number, diff: Difficulty, levelOverride?: number): Fighter {
  const m = monsterDef(id);
  const L = levelOverride ?? m.level;
  const s = monsterStats(L);
  const dm = DIFFICULTY[diff];
  const elem: Partial<Record<Elem, number>> = {};
  for (const e of m.weak) elem[e] = 1.5;
  for (const e of m.resist) elem[e] = 0.5;
  const hp = Math.round(s.hp * m.mul.hp * dm.hp);
  const rank = m.boss ? 8 : m.elite ? 3 : 1;
  return {
    key: `f${idx}`,
    side: 'foe',
    name: m.name,
    heroIdx: -1,
    monsterId: m.id,
    level: L,
    hp,
    maxHp: hp,
    mp: 0,
    maxMp: 0,
    atk: Math.round(s.atk * m.mul.atk * dm.atk),
    mag: Math.round(s.mag * m.mul.mag * dm.atk),
    def: Math.round(s.def * m.mul.def),
    res: Math.round(s.res * m.mul.res),
    spd: Math.round(s.spd * m.mul.spd),
    crit: 5,
    vol: 0,
    regen: 0,
    elem,
    row: m.row,
    statuses: [],
    undead: !!m.undead,
    skills: m.skills,
    boss: !!m.boss,
    elite: !!m.elite,
    enraged: false,
    defending: false,
    xp: Math.round(7 * Math.pow(L, 1.5) * m.mul.hp ** 0.5 * rank * dm.xp),
    gold: Math.round((5 + 3.2 * Math.pow(L, 1.3)) * rank * dm.gold),
    ranged: m.row === 'back',
  };
}

export const hasStatus = (f: Fighter, id: StatusId): Status | undefined => f.statuses.find((s) => s.id === id);

export function addStatus(f: Fighter, id: StatusId, turns: number, power = 0): void {
  const cur = hasStatus(f, id);
  if (cur) {
    cur.turns = Math.max(cur.turns, turns);
    cur.power = id === 'bouclier' ? cur.power + power : Math.max(cur.power, power);
  } else f.statuses.push({ id, turns, power });
}

export const NEGATIVE: StatusId[] = ['poison', 'brulure', 'etourdi', 'affaibli', 'brise', 'ralenti', 'aveugle', 'sommeil'];

export function eff(f: Fighter, stat: 'atk' | 'mag' | 'def' | 'res' | 'spd'): number {
  let v = f[stat];
  const st = (id: StatusId) => hasStatus(f, id);
  if (stat === 'atk' || stat === 'mag') {
    const force = st('force');
    if (force) v *= 1 + force.power;
    if (st('affaibli')) v *= 0.7;
    if (f.enraged) v *= 1.2;
  }
  if (stat === 'def' || stat === 'res') {
    const r = st('rempart');
    if (r) v *= 1 + r.power;
    const p = st('provoc');
    if (p) v *= 1 + p.power;
    if (st('brise')) v *= stat === 'def' ? 0.6 : 0.8;
  }
  if (stat === 'spd' && st('ralenti')) v *= 0.6;
  return v;
}

export const living = (fs: Fighter[], side: 'hero' | 'foe'): Fighter[] => fs.filter((f) => f.side === side && f.hp > 0);
