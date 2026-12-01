import { CLASSES, MAX_LEVEL } from '../data/classes';
import { ABYSS_BASE, LAST_FLOOR } from '../data/floors';
import { AFFIX_BY_KEY, BASE_BY_ID, CONSUMABLE_IDS, MAX_TIER, UNIQUE_BY_ID } from '../data/items';
import { derive, SLOTS } from './heroes';
import { makeName } from './items';
import { getFloor, tile } from './floor';
import { GUIDE_FLAG } from './guide';
import type { Affix, ClassId, ConsumableId, Difficulty, FloorProgress, GameState, Hero, Item, Rarity, Slot } from './types';

export const SAVE_VERSION = 3;
export const SLOT_COUNT = 3;
export const slotKey = (n: number): string => `kevlanterne.slot.${n}`;
export const backupKey = (n: number): string => `kevlanterne.slot.${n}.bak`;

export interface SaveFile {
  version: typeof SAVE_VERSION;
  savedAt: number;
  game: GameState;
}

export class SaveError extends Error {}

export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function encode(game: GameState, now = Date.now()): string {
  const data: SaveFile = { version: SAVE_VERSION, savedAt: now, game };
  const json = JSON.stringify(data);
  return JSON.stringify({ v: SAVE_VERSION, sum: checksum(json), data });
}

type Loose = Record<string, unknown>;
const isObj = (x: unknown): x is Loose => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, d: number, lo = -Infinity, hi = Infinity): number => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
const int = (x: unknown, d: number, lo = -Infinity, hi = Infinity): number => Math.round(num(x, d, lo, hi));
const str = (x: unknown, d: string, max = 40): string => (typeof x === 'string' ? x.slice(0, max) : d);
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string').slice(0, 500) : []);

export function decode(raw: string): SaveFile {
  let env: Loose;
  try {
    env = JSON.parse(raw) as Loose;
  } catch {
    throw new SaveError('Sauvegarde illisible');
  }
  if (!isObj(env) || !('data' in env)) throw new SaveError('Enveloppe invalide');
  if (typeof env.sum === 'string' && env.sum !== checksum(JSON.stringify(env.data))) throw new SaveError('Somme de contrôle invalide');
  const migrated = migrate(env.data);
  return { version: SAVE_VERSION, savedAt: int(migrated.savedAt, 0, 0), game: sanitizeGame(migrated.game) };
}

/**
 * v1 (préversion) : lanterne = nombre, primes { active, done }, pas de boutique
 * ni de graine d’Abîme. v2 : sans drapeau de premier geste guidé. v3 : format actuel.
 */
export function migrate(input: unknown): Loose {
  if (!isObj(input)) throw new SaveError('Données absentes');
  let d: Loose = { ...input };
  const v = typeof d.version === 'number' ? d.version : 1;
  if (v > SAVE_VERSION) throw new SaveError(`Sauvegarde d’une version future (${v})`);
  if (v === 1) {
    const g: Loose = isObj(d.game) ? { ...d.game } : {};
    if (typeof g.lantern === 'number') g.lantern = { lueur: g.lantern, capLvl: 0, effLvl: 0 };
    const b = isObj(g.bounties) ? g.bounties : {};
    g.paid = strs(b.done);
    delete g.bounties;
    g.shop = [];
    g.abyssSeed = typeof g.seed === 'number' ? g.seed : 1;
    d = { version: 2, savedAt: d.savedAt ?? 0, game: g };
  }
  if (d.version === 2) {
    // partie commencée avant le premier geste guidé : la main ne s’affiche que si l’équipe n’a jamais marché
    const g: Loose = isObj(d.game) ? { ...d.game } : {};
    const flags: Loose = isObj(g.flags) ? { ...g.flags } : {};
    const stats = isObj(g.stats) ? g.stats : {};
    if (typeof stats.steps === 'number' && stats.steps > 0) flags[GUIDE_FLAG] = true;
    g.flags = flags;
    d = { version: 3, savedAt: d.savedAt ?? 0, game: g };
  }
  return d;
}

function sanitizeItem(x: unknown): Item | null {
  if (!isObj(x)) return null;
  const base = typeof x.base === 'string' ? BASE_BY_ID[x.base] : undefined;
  if (!base) return null;
  const tier = int(x.tier, 1, 1, MAX_TIER);
  const affixes: Affix[] = (Array.isArray(x.affixes) ? x.affixes : [])
    .filter((a): a is Loose => isObj(a) && typeof a.k === 'string' && !!AFFIX_BY_KEY[a.k])
    .slice(0, 6)
    .map((a) => ({ k: a.k as Affix['k'], v: int(a.v, 1, -999, 999) }));
  const unique = typeof x.unique === 'string' && UNIQUE_BY_ID[x.unique] ? x.unique : undefined;
  return {
    uid: int(x.uid, 0, 0),
    base: base.id,
    tier,
    rarity: int(x.rarity, 0, 0, 4) as Rarity,
    affixes,
    plus: int(x.plus, 0, 0, 5),
    ...(unique ? { unique } : {}),
    name: str(x.name, makeName(base, tier, affixes), 60),
  };
}

function sanitizeHero(x: unknown, i: number): Hero | null {
  if (!isObj(x)) return null;
  const cls = typeof x.cls === 'string' && x.cls in CLASSES ? (x.cls as ClassId) : null;
  if (!cls) return null;
  const equip: Partial<Record<Slot, Item>> = {};
  const e = isObj(x.equip) ? x.equip : {};
  for (const s of SLOTS) {
    const it = sanitizeItem(e[s]);
    if (it && BASE_BY_ID[it.base]?.slot === s) equip[s] = it;
  }
  const h: Hero = {
    id: i,
    name: str(x.name, CLASSES[cls].names[0] ?? 'Héros', 14),
    cls,
    level: int(x.level, 1, 1, MAX_LEVEL),
    xp: int(x.xp, 0, 0),
    hp: 0,
    mp: 0,
    row: x.row === 'back' ? 'back' : 'front',
    equip,
  };
  const d = derive(h);
  h.hp = int(x.hp, d.maxHp, 0, d.maxHp);
  h.mp = int(x.mp, d.maxMp, 0, d.maxMp);
  return h;
}

function sanitizeProgress(x: unknown): FloorProgress {
  const p = isObj(x) ? x : {};
  return {
    seen: typeof p.seen === 'string' && /^[01]*$/.test(p.seen) ? p.seen : '',
    opened: strs(p.opened),
    chests: strs(p.chests),
    levers: strs(p.levers),
    fixed: strs(p.fixed),
    pickups: strs(p.pickups),
    notes: strs(p.notes),
    fountains: strs(p.fountains),
    shrines: strs(p.shrines),
  };
}

/** Nettoie un état de partie pour qu’aucune valeur aberrante ne fasse planter le jeu. */
export function sanitizeGame(x: unknown): GameState {
  const g = isObj(x) ? x : {};
  const party = (Array.isArray(g.party) ? g.party : []).map(sanitizeHero).filter((h): h is Hero => !!h).slice(0, 4);
  if (party.length === 0) throw new SaveError('Équipe absente');
  party.forEach((h, i) => (h.id = i));
  const cons = isObj(g.consumables) ? g.consumables : {};
  const consumables = Object.fromEntries(CONSUMABLE_IDS.map((id) => [id, int(cons[id], 0, 0, 999)])) as Record<ConsumableId, number>;
  const lan = isObj(g.lantern) ? g.lantern : {};
  const floors: Record<string, FloorProgress> = {};
  if (isObj(g.floors)) for (const [k, v] of Object.entries(g.floors)) if (/^\d+$/.test(k)) floors[k] = sanitizeProgress(v);
  const st = isObj(g.stats) ? g.stats : {};
  const diffs: Difficulty[] = ['conte', 'normal', 'cruel'];
  const seed = int(g.seed, 1, 0, 2 ** 32 - 1);
  const s: GameState = {
    seed,
    rng: int(g.rng, seed, 0, 2 ** 32 - 1),
    nextUid: int(g.nextUid, 1000, 0),
    party,
    bag: (Array.isArray(g.bag) ? g.bag : []).map(sanitizeItem).filter((i): i is Item => !!i).slice(0, 80),
    gold: int(g.gold, 0, 0, 1e9),
    shards: int(g.shards, 0, 0, 9999),
    consumables,
    keys: strs(g.keys),
    lantern: { lueur: num(lan.lueur, 150, 0, 400), capLvl: int(lan.capLvl, 0, 0, 4), effLvl: int(lan.effLvl, 0, 0, 4) },
    location: { kind: 'town' },
    floors,
    maxFloor: int(g.maxFloor, 0, 0, LAST_FLOOR),
    wicks: int(g.wicks, 0, 0, 4),
    flags: isObj(g.flags) ? Object.fromEntries(Object.entries(g.flags).filter(([, v]) => typeof v === 'boolean')) as Record<string, boolean> : {},
    stats: {
      steps: int(st.steps, 0, 0),
      battles: int(st.battles, 0, 0),
      kills: int(st.kills, 0, 0),
      wipes: int(st.wipes, 0, 0),
      chests: int(st.chests, 0, 0),
      playTime: num(st.playTime, 0, 0),
      goldEarned: int(st.goldEarned, 0, 0),
    },
    stepsSinceFight: int(g.stepsSinceFight, 0, 0, 999),
    abyssBest: int(g.abyssBest, 0, 0, 999),
    ended: g.ended === true,
    difficulty: diffs.includes(g.difficulty as Difficulty) ? (g.difficulty as Difficulty) : 'normal',
    shop: (Array.isArray(g.shop) ? g.shop : []).map(sanitizeItem).filter((i): i is Item => !!i).slice(0, 20),
    paid: strs(g.paid),
    abyssSeed: int(g.abyssSeed, seed, 0, 2 ** 32 - 1),
  };
  // uid uniques et supérieurs au compteur
  let maxUid = s.nextUid;
  const all = [...s.bag, ...s.shop, ...s.party.flatMap((h) => SLOTS.map((sl) => h.equip[sl]).filter((i): i is Item => !!i))];
  const seen = new Set<number>();
  for (const it of all) {
    if (seen.has(it.uid) || it.uid <= 0) it.uid = ++maxUid;
    seen.add(it.uid);
    maxUid = Math.max(maxUid, it.uid);
  }
  s.nextUid = maxUid;
  // position : uniquement sur une case praticable d’un étage connu
  const loc = isObj(g.location) ? g.location : {};
  if (loc.kind === 'dungeon') {
    const floor = int(loc.floor, 1, 1, ABYSS_BASE + 999);
    const valid = floor <= LAST_FLOOR || (floor > ABYSS_BASE && s.ended);
    if (valid) {
      try {
        const f = getFloor(floor, s.abyssSeed);
        const xx = int(loc.x, -1);
        const yy = int(loc.y, -1);
        const c = tile(f, xx, yy);
        if (!'#~'.includes(c)) s.location = { kind: 'dungeon', floor, x: xx, y: yy, dir: int(loc.dir, 0, 0, 3) as 0 | 1 | 2 | 3 };
      } catch {
        /* étage invalide : retour en ville */
      }
    }
  }
  return s;
}

/** Stockage abstrait (localStorage dans le navigateur, mémoire dans les tests). */
export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/** Lecture qui ne lève jamais (stockage interdit, navigation privée…). */
function safeGet(store: Store, k: string): string | null {
  try {
    return store.getItem(k);
  } catch {
    return null;
  }
}

/**
 * Écrit un emplacement. L’ancienne version saine devient la copie de secours ;
 * si la copie ne tient pas (stockage plein), la sauvegarde principale passe
 * quand même. Seule l’écriture principale peut lever une erreur.
 */
export function writeSlot(store: Store, slot: number, game: GameState, now = Date.now()): void {
  const prev = safeGet(store, slotKey(slot));
  if (prev) {
    try {
      decode(prev);
      store.setItem(backupKey(slot), prev);
    } catch {
      /* copie corrompue ou stockage plein : on n’en garde pas */
    }
  }
  store.setItem(slotKey(slot), encode(game, now));
}

export interface SlotInfo {
  slot: number;
  file: SaveFile | null;
  restored: boolean;
  error?: string;
}

/** Lit un emplacement ; bascule sur la copie de secours si l’original est abîmé. */
export function readSlot(store: Store, slot: number): SlotInfo {
  const raw = safeGet(store, slotKey(slot));
  if (!raw) return { slot, file: null, restored: false };
  try {
    return { slot, file: decode(raw), restored: false };
  } catch (e) {
    const bak = safeGet(store, backupKey(slot));
    if (bak) {
      try {
        return { slot, file: decode(bak), restored: true };
      } catch {
        /* copie de secours aussi abîmée */
      }
    }
    return { slot, file: null, restored: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function deleteSlot(store: Store, slot: number): void {
  try {
    store.removeItem(slotKey(slot));
    store.removeItem(backupKey(slot));
  } catch {
    /* stockage interdit : rien à effacer */
  }
}

export function memoryStore(): Store & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}
