/** Types partagés du cœur de simulation (aucune dépendance au DOM). */

export type Dir = 0 | 1 | 2 | 3; // 0 nord, 1 est, 2 sud, 3 ouest
export type Row = 'front' | 'back';

export type ClassId = 'lame' | 'gardien' | 'rodeuse' | 'lumen' | 'arcaniste' | 'cendreur';
export type Elem = 'phys' | 'feu' | 'givre' | 'foudre' | 'sacre' | 'ombre' | 'poison';

export type StatKey = 'for' | 'agi' | 'int' | 'esp' | 'end';
export type BonusKey =
  | StatKey
  | 'pv'
  | 'fe'
  | 'atk'
  | 'mag'
  | 'def'
  | 'res'
  | 'spd'
  | 'crit'
  | 'vol'
  | 'regen'
  | 'lueur'
  | 'resFeu'
  | 'resGivre'
  | 'resOmbre'
  | 'resPoison';

export type Slot = 'arme' | 'armure' | 'tete' | 'acc';
export type Rarity = 0 | 1 | 2 | 3 | 4; // commun, raffiné, rare, épique, légendaire

export interface Affix {
  k: BonusKey;
  v: number;
}

export interface Item {
  uid: number;
  base: string;
  tier: number;
  rarity: Rarity;
  affixes: Affix[];
  plus: number;
  unique?: string;
  name: string;
}

export interface Hero {
  id: number;
  name: string;
  cls: ClassId;
  level: number;
  xp: number;
  hp: number;
  mp: number;
  row: Row;
  equip: Partial<Record<Slot, Item>>;
}

export type StatusId =
  | 'poison'
  | 'brulure'
  | 'etourdi'
  | 'affaibli'
  | 'brise'
  | 'ralenti'
  | 'force'
  | 'rempart'
  | 'regen'
  | 'provoc'
  | 'esquive'
  | 'bouclier'
  | 'aveugle'
  | 'sommeil';

export interface Status {
  id: StatusId;
  turns: number;
  power: number;
}

export type ConsumableId = 'soin' | 'grandSoin' | 'ferveur' | 'huile' | 'sel' | 'braise' | 'retour' | 'bombe';

export interface FloorProgress {
  seen: string;
  opened: string[];
  chests: string[];
  levers: string[];
  fixed: string[];
  pickups: string[];
  notes: string[];
  fountains: string[];
  shrines: string[];
}

export type Location = { kind: 'town' } | { kind: 'dungeon'; floor: number; x: number; y: number; dir: Dir };

export interface Lantern {
  lueur: number;
  capLvl: number;
  effLvl: number;
}

export interface GameStats {
  steps: number;
  battles: number;
  kills: number;
  wipes: number;
  chests: number;
  playTime: number;
  goldEarned: number;
}

export interface GameState {
  seed: number;
  rng: number;
  nextUid: number;
  party: Hero[];
  bag: Item[];
  gold: number;
  shards: number;
  consumables: Record<ConsumableId, number>;
  keys: string[];
  lantern: Lantern;
  location: Location;
  floors: Record<string, FloorProgress>;
  maxFloor: number;
  wicks: number;
  flags: Record<string, boolean>;
  stats: GameStats;
  stepsSinceFight: number;
  abyssBest: number;
  ended: boolean;
  difficulty: Difficulty;
  shop: Item[];
  /** Primes déjà payées. */
  paid: string[];
  /** Graine de l’Abîme (changée à chaque nouvelle descente). */
  abyssSeed: number;
}

export type Difficulty = 'conte' | 'normal' | 'cruel';

export const DIR_DX: readonly number[] = [0, 1, 0, -1];
export const DIR_DY: readonly number[] = [-1, 0, 1, 0];
export const DIR_NAMES = ['Nord', 'Est', 'Sud', 'Ouest'] as const;

export const turnLeft = (d: Dir): Dir => ((d + 3) % 4) as Dir;
export const turnRight = (d: Dir): Dir => ((d + 1) % 4) as Dir;
export const turnBack = (d: Dir): Dir => ((d + 2) % 4) as Dir;
export const cellKey = (x: number, y: number): string => `${x},${y}`;
