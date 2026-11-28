import { CLASSES } from '../data/classes';
import { ABYSS_BASE, LAST_FLOOR } from '../data/floors';
import type { FloorObject } from '../data/floors/types';
import { monster as monsterDef } from '../data/monsters';
import { derive } from './heroes';
import { blockAt, floorKey, getFloor, markSeen, progressOf, tile, type Floor } from './floor';
import { addItem, isDark, lanternCap, lootItem, lueurPerStep, rngOf } from './state';
import type { Dir, GameState, Item } from './types';
import { cellKey, DIR_DX, DIR_DY, turnBack, turnLeft, turnRight } from './types';

export type Tone = 'info' | 'good' | 'bad' | 'lore';

export interface BattleRequest {
  foes: { id: string; level?: number }[];
  fixed?: string;
  boss?: boolean;
  wick?: number;
  unique?: string;
  text?: string;
  ambush: 'heroes' | 'foes' | null;
  /** Case d’où l’on vient (repli en cas de fuite face à un combat fixe). */
  back?: { x: number; y: number };
}

export type ExploreEvent =
  | { t: 'msg'; text: string; tone: Tone }
  | { t: 'note'; title: string; text: string }
  | { t: 'bump' }
  | { t: 'step' }
  | { t: 'turn' }
  | { t: 'door'; x: number; y: number }
  | { t: 'battle'; req: BattleRequest }
  | { t: 'floor'; floor: number }
  | { t: 'town' }
  | { t: 'chest'; items: Item[]; gold: number; shards: number }
  | { t: 'trap'; dmg: number; avoided: boolean }
  | { t: 'teleport' }
  | { t: 'spin' }
  | { t: 'merchant'; name: string }
  | { t: 'lever'; gate: string }
  | { t: 'shrine' }
  | { t: 'fountain' }
  | { t: 'secret'; x: number; y: number }
  | { t: 'key'; name: string }
  | { t: 'dark' };

export const SIGHT = 1;

export function here(s: GameState): { f: Floor; x: number; y: number; dir: Dir } {
  if (s.location.kind !== 'dungeon') throw new Error('Pas dans le donjon');
  const { floor, x, y, dir } = s.location;
  return { f: getFloor(floor, s.abyssSeed), x, y, dir };
}

export function hasClass(s: GameState, cls: string): boolean {
  return s.party.some((h) => h.cls === cls && h.hp > 0);
}

/** Entre dans un étage par son escalier montant (ou à une position donnée). */
export function enterFloor(s: GameState, floorId: number, at?: { x: number; y: number; dir?: Dir }): ExploreEvent[] {
  const f = getFloor(floorId, s.abyssSeed);
  const pos = at ?? f.up;
  s.location = { kind: 'dungeon', floor: floorId, x: pos.x, y: pos.y, dir: at?.dir ?? f.def.startDir };
  if (floorId <= LAST_FLOOR) s.maxFloor = Math.max(s.maxFloor, floorId);
  if (floorId > ABYSS_BASE) s.abyssBest = Math.max(s.abyssBest, floorId - ABYSS_BASE);
  s.stepsSinceFight = 0;
  const p = progressOf(s, f);
  markSeen(p, f, pos.x, pos.y, SIGHT);
  return [{ t: 'floor', floor: floorId }, { t: 'msg', text: `${f.def.name}. ${f.def.intro}`, tone: 'lore' }];
}

export function turn(s: GameState, how: 'left' | 'right' | 'back'): ExploreEvent[] {
  if (s.location.kind !== 'dungeon') return [];
  const d = s.location.dir;
  s.location.dir = how === 'left' ? turnLeft(d) : how === 'right' ? turnRight(d) : turnBack(d);
  return [{ t: 'turn' }];
}

export type MoveDir = 'fwd' | 'back' | 'left' | 'right';

function moveDir(d: Dir, m: MoveDir): Dir {
  return m === 'fwd' ? d : m === 'back' ? turnBack(d) : m === 'left' ? turnLeft(d) : turnRight(d);
}

/** Avance d’une case (ou pas de côté). */
export function move(s: GameState, m: MoveDir): ExploreEvent[] {
  const { f, x, y, dir } = here(s);
  const md = moveDir(dir, m);
  const nx = x + (DIR_DX[md] ?? 0);
  const ny = y + (DIR_DY[md] ?? 0);
  const ev: ExploreEvent[] = [];
  const p = progressOf(s, f);
  const block = blockAt(s, f, nx, ny);
  if (block === 'lock') {
    if (s.keys.includes(floorKey(f))) {
      p.opened.push(cellKey(nx, ny));
      ev.push({ t: 'door', x: nx, y: ny }, { t: 'msg', text: 'La clé tourne dans la serrure. La porte s’ouvre.', tone: 'good' });
    } else {
      ev.push({ t: 'bump' }, { t: 'msg', text: 'Une porte verrouillée. Il faut trouver sa clé à cet étage.', tone: 'info' });
    }
    return ev;
  }
  if (block === 'gate') return [{ t: 'bump' }, { t: 'msg', text: 'Une herse de fer barre le passage. Un levier doit l’ouvrir.', tone: 'info' }];
  if (block === 'water') return [{ t: 'bump' }, { t: 'msg', text: f.zone === 3 ? 'De la fonte en fusion. Impossible de passer.' : 'Un gouffre d’eau noire. Impossible de passer.', tone: 'info' }];
  if (block) {
    ev.push({ t: 'bump' });
    if (block === 'secret' && hasClass(s, 'rodeuse') && rngOf(s).chance(0.35)) ev.push({ t: 'msg', text: 'Votre rôdeuse fronce les sourcils : ce mur sonne creux…', tone: 'info' });
    return ev;
  }
  if (tile(f, nx, ny) === '+') ev.push({ t: 'door', x: nx, y: ny });
  s.location = { kind: 'dungeon', floor: f.id, x: nx, y: ny, dir };
  s.stats.steps += 1;
  s.stepsSinceFight += 1;
  ev.push({ t: 'step' });
  // lanterne
  const before = s.lantern.lueur;
  s.lantern.lueur = Math.max(0, s.lantern.lueur - lueurPerStep(s));
  if (before > 0 && s.lantern.lueur <= 0) ev.push({ t: 'dark' }, { t: 'msg', text: 'La lanterne s’éteint. Les ténèbres se referment sur vous…', tone: 'bad' });
  else if (before > 25 && s.lantern.lueur <= 25) ev.push({ t: 'msg', text: 'La flamme de la lanterne vacille. Pensez à l’huile.', tone: 'bad' });
  const darkTile = tile(f, nx, ny) === 'D';
  if (!darkTile) markSeen(p, f, nx, ny, SIGHT);
  ev.push(...arrive(s, f, nx, ny, { x, y }));
  return ev;
}

/** Effets d’arrivée sur une case. */
function arrive(s: GameState, f: Floor, x: number, y: number, from: { x: number; y: number }): ExploreEvent[] {
  const ev: ExploreEvent[] = [];
  const p = progressOf(s, f);
  const k = cellKey(x, y);
  const c = tile(f, x, y);
  const rng = rngOf(s);
  if (c === '>') {
    const next = f.abyss ? f.id + 1 : f.id + 1;
    if (!f.abyss && f.id >= LAST_FLOOR) return ev;
    return enterFloor(s, next);
  }
  if (c === '<') {
    if (f.id === 1) {
      s.location = { kind: 'town' };
      return [{ t: 'town' }];
    }
    if (f.abyss) {
      s.location = { kind: 'town' };
      return [{ t: 'town' }, { t: 'msg', text: 'Vous remontez de l’Abîme jusqu’à Morne.', tone: 'info' }];
    }
    const prev = getFloor(f.id - 1);
    const at = prev.down ?? prev.up;
    const evs = enterFloor(s, f.id - 1, { x: at.x, y: at.y, dir: turnBack(prev.def.startDir) });
    return evs;
  }
  if (c === 'T' && !p.opened.includes(k)) {
    p.opened.push(k);
    const scout = s.party.find((h) => h.cls === 'rodeuse' && h.hp > 0);
    if (scout) {
      ev.push({ t: 'trap', dmg: 0, avoided: true }, { t: 'msg', text: `${scout.name} repère une plaque piégée et la désamorce.`, tone: 'good' });
    } else {
      let total = 0;
      for (const h of s.party) {
        if (h.hp <= 0) continue;
        const dmg = Math.max(1, Math.round(derive(h).maxHp * 0.12));
        h.hp = Math.max(1, h.hp - dmg);
        total += dmg;
      }
      ev.push({ t: 'trap', dmg: total, avoided: false }, { t: 'msg', text: 'Clac ! Des pointes jaillissent du sol.', tone: 'bad' });
    }
  }
  if (c === 'R') {
    const d = rng.int(0, 3) as Dir;
    if (s.location.kind === 'dungeon') s.location.dir = d;
    ev.push({ t: 'spin' }, { t: 'msg', text: 'Le sol pivote sous vos pieds. Vous voilà désorientés.', tone: 'info' });
  }
  if (c === 'F') {
    if (!p.fountains.includes(k)) {
      p.fountains.push(k);
      for (const h of s.party) {
        if (h.hp <= 0) continue;
        const d = derive(h);
        h.hp = d.maxHp;
        h.mp = d.maxMp;
      }
      ev.push({ t: 'fountain' }, { t: 'msg', text: 'L’eau de la fontaine vous rend toutes vos forces. Elle se tarit jusqu’à votre prochain passage à Morne.', tone: 'good' });
    } else ev.push({ t: 'msg', text: 'La fontaine est tarie pour l’instant.', tone: 'info' });
  }
  if (c === 'A') {
    const first = !p.shrines.includes(k);
    if (first) p.shrines.push(k);
    s.lantern.lueur = lanternCap(s);
    const blessed = !p.fountains.includes(k);
    if (blessed) {
      p.fountains.push(k);
      for (const h of s.party) {
        if (h.hp <= 0) continue;
        const d = derive(h);
        h.hp = d.maxHp;
        h.mp = d.maxMp;
      }
    }
    const what = blessed ? 'Lanterne ravivée, blessures refermées.' : 'Lanterne ravivée (les soins de l’autel reviendront après un passage à Morne).';
    ev.push({ t: 'shrine' }, { t: 'msg', text: first ? `Un autel de lueur s’embrase. ${what} Le monte-charge de Morne pourra désormais vous ramener ici.` : `L’autel brûle pour vous. ${what}`, tone: 'good' });
  }
  if (c === 'C' && !p.chests.includes(k)) {
    p.chests.push(k);
    ev.push(openChest(s, f, { kind: 'chest' }));
  }
  const o = f.objects.get(k);
  if (o) ev.push(...touchObject(s, f, o.obj, k, from));
  if (!ev.some((e) => e.t === 'battle' || e.t === 'floor' || e.t === 'town')) {
    const enc = randomEncounter(s, f, x, y);
    if (enc) ev.push(enc);
  }
  return ev;
}

function openChest(s: GameState, f: Floor, o: Extract<FloorObject, { kind: 'chest' }>): ExploreEvent {
  const rng = rngOf(s);
  const items: Item[] = [];
  const floorForLoot = o.tier ? Math.ceil(o.tier / 0.62) : f.id;
  items.push(lootItem(s, floorForLoot, { luck: 1, ...(o.rarity !== undefined ? { rarity: o.rarity } : {}) }));
  if (o.unique) items.push(lootItem(s, f.id, { unique: o.unique }));
  if (!o.tier && rng.chance(0.3)) s.consumables[rng.pick(['soin', 'huile', 'ferveur', 'sel'] as const)] += 1;
  const tier = f.abyss ? 10 : f.id;
  const gold = o.gold ?? Math.round((15 + tier * 14) * rng.spread(0.3));
  const shards = o.shards ?? (rng.chance(0.12) ? 1 : 0);
  s.gold += gold;
  s.stats.goldEarned += gold;
  s.shards += shards;
  s.stats.chests += 1;
  items.forEach((it) => addItem(s, it));
  return { t: 'chest', items, gold, shards };
}

function touchObject(s: GameState, f: Floor, o: FloorObject, k: string, from: { x: number; y: number }): ExploreEvent[] {
  const p = progressOf(s, f);
  switch (o.kind) {
    case 'note': {
      const first = !p.notes.includes(k);
      if (first) p.notes.push(k);
      return [{ t: 'note', title: o.title, text: o.text }];
    }
    case 'key':
      if (p.pickups.includes(k)) return [];
      p.pickups.push(k);
      if (!s.keys.includes(o.key)) s.keys.push(o.key);
      return [{ t: 'key', name: o.name }, { t: 'msg', text: `Vous trouvez : ${o.name}.`, tone: 'good' }];
    case 'lock':
      return [];
    case 'lever':
      if (p.levers.includes(k)) return [{ t: 'msg', text: 'Le levier est déjà abaissé.', tone: 'info' }];
      p.levers.push(k);
      return [{ t: 'lever', gate: o.gate }, { t: 'msg', text: 'Vous abaissez le levier. Au loin, une herse se lève dans un fracas de chaînes.', tone: 'good' }];
    case 'chest':
      if (p.chests.includes(k)) return [];
      p.chests.push(k);
      return [openChest(s, f, o)];
    case 'teleport': {
      const [tx, ty] = o.to;
      if (s.location.kind === 'dungeon') {
        s.location.x = tx;
        s.location.y = ty;
      }
      markSeen(p, f, tx, ty, SIGHT);
      return [{ t: 'teleport' }, { t: 'msg', text: o.text ?? 'La dalle s’illumine : vous êtes ailleurs.', tone: 'info' }];
    }
    case 'merchant':
      return [{ t: 'merchant', name: o.name }];
    case 'npc':
      return [{ t: 'note', title: o.name, text: o.text }];
    case 'fixed': {
      if (p.fixed.includes(o.id)) return [];
      const level = f.def.monsterLevel;
      return [
        {
          t: 'battle',
          req: {
            foes: o.foes.map((id) => ({ id, ...(level ? { level: Math.max(level, monsterDef(id).level) } : {}) })),
            fixed: o.id,
            ...(o.boss ? { boss: true } : {}),
            ...(o.wick ? { wick: o.wick } : {}),
            ...(o.unique ? { unique: o.unique } : {}),
            text: o.text,
            ambush: null,
            back: from,
          },
        },
      ];
    }
  }
}

/** Tirage d’une rencontre aléatoire après un pas. */
export function randomEncounter(s: GameState, f: Floor, x: number, y: number): ExploreEvent | null {
  const c = tile(f, x, y);
  if ('<>AF'.includes(c) || f.objects.has(cellKey(x, y))) return null;
  if (s.stepsSinceFight < 5) return null;
  const rng = rngOf(s);
  const dark = isDark(s);
  const rate = f.def.rate * (dark ? 1.8 : 1) * (s.flags.repousse ? 0.5 : 1);
  if (!rng.chance(rate)) return null;
  const group = rng.weighted(
    f.def.encounters.map(([g]) => g),
    f.def.encounters.map(([, w]) => w),
  );
  const base = f.def.monsterLevel ?? f.def.level[0];
  const foes = group.map((id) => {
    const m = monsterDef(id);
    return { id, level: Math.max(m.level, base + rng.int(0, 1)) };
  });
  const scout = hasClass(s, 'rodeuse') ? 0.08 : 0;
  const roll = rng.next();
  const ambush: BattleRequest['ambush'] = roll < (dark ? 0.22 : 0.08) ? 'foes' : roll > 1 - (0.08 + scout) ? 'heroes' : null;
  return { t: 'battle', req: { foes, ambush } };
}

/** Examine la case en face (murs secrets, rappel de l’objet sous les pieds). */
export function examine(s: GameState): ExploreEvent[] {
  const { f, x, y, dir } = here(s);
  const nx = x + (DIR_DX[dir] ?? 0);
  const ny = y + (DIR_DY[dir] ?? 0);
  const p = progressOf(s, f);
  const k = cellKey(nx, ny);
  if (tile(f, nx, ny) === 'S' && !p.opened.includes(k)) {
    p.opened.push(k);
    markSeen(p, f, nx, ny, 0);
    return [{ t: 'secret', x: nx, y: ny }, { t: 'msg', text: 'La pierre cède sous vos doigts : un passage secret !', tone: 'good' }];
  }
  const under = f.objects.get(cellKey(x, y));
  if (under?.obj.kind === 'note') return [{ t: 'note', title: under.obj.title, text: under.obj.text }];
  if (under?.obj.kind === 'merchant') return [{ t: 'merchant', name: under.obj.name }];
  const front = tile(f, nx, ny);
  if (front === '#') return [{ t: 'msg', text: 'Un mur. Froid et solide.', tone: 'info' }];
  return [{ t: 'msg', text: 'Rien de particulier.', tone: 'info' }];
}

export function useOil(s: GameState): boolean {
  if (s.consumables.huile <= 0) return false;
  s.consumables.huile -= 1;
  s.lantern.lueur = Math.min(lanternCap(s), s.lantern.lueur + 50);
  return true;
}

/** Rôle de la classe pour l’interface (rappel). */
export const classLabel = (cls: keyof typeof CLASSES): string => CLASSES[cls].name;

/**
 * Descente depuis le monte-charge de Morne vers un point de passage : l’Abîme
 * (nouvelle graine à chaque plongée, au plus profond atteint), un autel activé
 * ou l’entrée d’un étage.
 */
export function descendTo(s: GameState, wp: { floor: number; x: number; y: number }): void {
  if (wp.floor > ABYSS_BASE) {
    s.abyssSeed = rngOf(s).int(1, 2 ** 30);
    enterFloor(s, ABYSS_BASE + Math.max(1, s.abyssBest));
  } else if (wp.x >= 0 && wp.floor > 1) enterFloor(s, wp.floor, { x: wp.x, y: wp.y });
  else enterFloor(s, wp.floor);
}
