import { battleRewards, createBattle, writeBack, type Battle, type BattleCtx } from './combat';
import { gainXp, derive, type LevelUp } from './heroes';
import type { BattleRequest } from './explore';
import { getFloor, progressOf } from './floor';
import { addItem, isDark, lootItem, rngOf } from './state';
import type { GameState, Item } from './types';

export interface BattleSession {
  battle: Battle;
  req: BattleRequest;
}

export function startBattle(s: GameState, req: BattleRequest): BattleSession {
  s.stats.battles += 1;
  s.stepsSinceFight = 0;
  const battle = createBattle(s.party, req.foes, s.difficulty, { ambush: req.ambush, encounter: req.fixed ?? '' });
  return { battle, req };
}

export function battleCtx(s: GameState): BattleCtx {
  return {
    rng: rngOf(s),
    useItem: (id) => {
      if ((s.consumables[id] ?? 0) <= 0) return false;
      s.consumables[id] -= 1;
      return true;
    },
    spendLueur: (n) => {
      if (s.lantern.lueur < n) return false;
      s.lantern.lueur -= n;
      return true;
    },
    dark: isDark(s),
  };
}

export interface BattleOutcome {
  result: 'win' | 'lose' | 'fled';
  xp: number;
  gold: number;
  shards: number;
  items: Item[];
  levelUps: LevelUp[];
  wick?: number;
  ending?: boolean;
}

function currentFloorId(s: GameState): number {
  return s.location.kind === 'dungeon' ? s.location.floor : 1;
}

/** Applique l’issue d’un combat à la partie. */
export function finishBattle(s: GameState, sess: BattleSession): BattleOutcome {
  const { battle, req } = sess;
  writeBack(battle, s.party);
  const result = battle.result ?? 'lose';
  const out: BattleOutcome = { result, xp: 0, gold: 0, shards: 0, items: [], levelUps: [] };
  const floorId = currentFloorId(s);
  if (result === 'fled') {
    if (req.back && s.location.kind === 'dungeon') {
      s.location.x = req.back.x;
      s.location.y = req.back.y;
    }
    return out;
  }
  if (result === 'lose') {
    s.stats.wipes += 1;
    const lost = Math.floor(s.gold / 2);
    s.gold -= lost;
    out.gold = -lost;
    s.location = { kind: 'town' };
    for (const h of s.party) {
      const d = derive(h);
      h.hp = Math.max(1, Math.round(d.maxHp * 0.25));
      h.mp = Math.round(d.maxMp * 0.25);
    }
    return out;
  }
  // victoire
  const rng = rngOf(s);
  const r = battleRewards(battle);
  const foes = battle.fighters.filter((f) => f.side === 'foe');
  s.stats.kills += foes.length;
  const living = s.party.filter((h) => h.hp > 0);
  out.xp = Math.round(r.xp * 0.55);
  for (const h of living) out.levelUps.push(...gainXp(h, out.xp));
  out.gold = r.gold;
  s.gold += r.gold;
  s.stats.goldEarned += r.gold;
  for (const f of foes) {
    const chance = f.boss ? 1 : f.elite ? 1 : 0.07;
    if (!rng.chance(chance)) continue;
    const rarity = f.boss ? 3 : f.elite ? (rng.chance(0.4) ? 2 : 1) : undefined;
    out.items.push(lootItem(s, floorId, { luck: f.boss ? 2 : 1, ...(rarity !== undefined ? { rarity } : {}) }));
  }
  if (req.unique) out.items.push(lootItem(s, floorId, { unique: req.unique }));
  if (req.boss) {
    out.shards += 2;
    s.consumables.braise += 1;
  } else if (foes.some((f) => f.elite)) out.shards += 1;
  s.shards += out.shards;
  out.items.forEach((it) => addItem(s, it));
  // régénération de Ferveur après combat (un peu, pour fluidifier)
  for (const h of living) {
    const d = derive(h);
    h.mp = Math.min(d.maxMp, h.mp + Math.round(d.maxMp * 0.05));
  }
  if (req.fixed && s.location.kind === 'dungeon') {
    const f = getFloor(s.location.floor, s.abyssSeed);
    const p = progressOf(s, f);
    if (!p.fixed.includes(req.fixed)) p.fixed.push(req.fixed);
  }
  if (req.wick) {
    s.wicks = Math.max(s.wicks, req.wick);
    out.wick = req.wick;
    if (req.wick >= 4 && !s.ended) {
      s.ended = true;
      out.ending = true;
    }
  }
  return out;
}
