import { ABYSS_BASE, LAST_FLOOR } from '../data/floors';
import { battleCtx, finishBattle, startBattle, type BattleOutcome } from './battleFlow';
import { resolveRound, type Command } from './combat';
import { enterFloor, examine, here, move, turn, type ExploreEvent } from './explore';
import { castField, fieldSkills, useField } from './field';
import { blockAt, progressOf, tile, type Floor } from './floor';
import { derive, SLOTS } from './heroes';
import { baseOf, canEquip, itemScore, upgradeCost, MAX_PLUS } from './items';
import { lanternCap, rngOf } from './state';
import { heroAuto } from './tactics';
import { arriveInTown, buyConsumable, buyItem, equip, lanternUpgradeCost, rest, revive, reviveCost, sellItem, upgradeItem, upgradeLantern, waypoints } from './town';
import type { Dir, GameState } from './types';
import { cellKey, DIR_DX, DIR_DY } from './types';

/**
 * Bot de test : joue la partie entière avec les mêmes règles que le joueur
 * (déplacements case par case, combats tour par tour, ville). Il sert à
 * prouver que le jeu est finissable et à mesurer l’équilibrage.
 */
export interface BotReport {
  finished: boolean;
  steps: number;
  battles: number;
  wipes: number;
  levels: number[];
  floorLog: { floor: number; level: number; steps: number }[];
  actions: number;
  reason: string;
  wipeLog: string[];
}

type Pos = { x: number; y: number };

/** Combat automatique complet ; renvoie l’issue appliquée. */
export function autoBattle(s: GameState, ev: Extract<ExploreEvent, { t: 'battle' }>): BattleOutcome {
  const sess = startBattle(s, ev.req);
  const important = !!ev.req.boss || !!ev.req.fixed;
  for (let round = 0; round < 80 && !sess.battle.result; round++) {
    const ctx = battleCtx(s);
    const cmds: Command[] = sess.battle.fighters
      .filter((f) => f.side === 'hero' && f.hp > 0)
      .map((f) => heroAuto(sess.battle, f, { items: s.consumables, lueur: s.lantern.lueur, important }));
    resolveRound(ctx, sess.battle, cmds);
  }
  if (!sess.battle.result) sess.battle.result = 'lose';
  return finishBattle(s, sess);
}

/** Meilleur équipement disponible pour chaque héros. */
export function autoEquip(s: GameState): void {
  for (const [i, h] of s.party.entries()) {
    for (const slot of SLOTS) {
      const cur = h.equip[slot];
      let best = cur ? itemScore(h, cur) : -1;
      let pick = -1;
      for (const it of s.bag) {
        if (baseOf(it).slot !== slot || !canEquip(h, it)) continue;
        const sc = itemScore(h, it);
        if (sc > best + 0.01) {
          best = sc;
          pick = it.uid;
        }
      }
      if (pick >= 0) equip(s, i, pick);
    }
  }
}

function townRoutine(s: GameState): void {
  arriveInTown(s);
  for (let i = 0; i < s.party.length; i++) if ((s.party[i]?.hp ?? 1) <= 0 && s.gold >= reviveCost(s.party[i]?.level ?? 1)) revive(s, i);
  rest(s);
  // vend tout ce qui ne sert à personne
  autoEquip(s);
  for (const it of [...s.bag]) sellItem(s, it.uid);
  // achats : consommables vitaux d’abord
  const want: [Parameters<typeof buyConsumable>[1], number][] = [
    ['retour', 2],
    ['soin', 8],
    ['huile', 4],
    ['braise', 2],
    ['ferveur', 3],
  ];
  const healer = s.party.some((h) => h.cls === 'lumen');
  if (!healer) want.push(['soin', 16], ['grandSoin', 5], ['braise', 4]);
  for (const [id, n] of want) while (s.consumables[id] < n && buyConsumable(s, id).ok);
  // boutique : objets qui améliorent quelqu’un
  for (const it of [...s.shop]) {
    const gain = s.party.some((h) => canEquip(h, it) && itemScore(h, it) > (h.equip[baseOf(it).slot] ? itemScore(h, h.equip[baseOf(it).slot]!) : -1) + 2);
    if (gain) buyItem(s, it.uid);
  }
  autoEquip(s);
  for (const it of [...s.bag]) sellItem(s, it.uid);
  for (const k of ['eff', 'cap'] as const) {
    const c = lanternUpgradeCost(k, s);
    if (c && s.gold >= c.gold + 300) upgradeLantern(s, k);
  }
  // affûtage des armes
  for (const h of s.party) {
    const w = h.equip.arme;
    if (w && w.plus < MAX_PLUS && s.gold > upgradeCost(w) * 2.5) upgradeItem(s, w.uid);
  }
  rest(s);
}

function needTown(s: GameState): boolean {
  const alive = s.party.filter((h) => h.hp > 0);
  const ko = s.party.filter((h) => h.hp <= 0);
  const canRevive = ko.some((h) => s.gold >= reviveCost(h.level));
  if (ko.length && canRevive && s.consumables.braise === 0 && !s.party.some((h) => h.hp > 0 && fieldSkills(s, h.id).includes('releve'))) return true;
  const hpRatio = alive.reduce((a, h) => a + h.hp / derive(h).maxHp, 0) / Math.max(1, s.party.length);
  const healerMp = s.party.some((h) => h.hp > 0 && fieldSkills(s, h.id).includes('soin') && h.mp >= 8);
  if (hpRatio < 0.45 && !healerMp && s.consumables.soin < 2) return true;
  const mpRatio = alive.reduce((a, h) => a + h.mp / derive(h).maxMp, 0) / Math.max(1, alive.length);
  if (mpRatio < 0.12 && s.consumables.ferveur === 0) return true;
  return false;
}

/** Soins hors combat entre deux rencontres. */
function patchUp(s: GameState): void {
  for (let guard = 0; guard < 12; guard++) {
    const ko = s.party.findIndex((h) => h.hp <= 0);
    const healer = s.party.findIndex((h) => h.hp > 0 && fieldSkills(s, h.id).length > 0);
    if (ko >= 0) {
      if (healer >= 0 && castField(s, healer, 'releve', ko).ok) continue;
      if (useField(s, 'braise', ko).ok) continue;
    }
    const low = s.party
      .map((h, i) => ({ i, r: h.hp > 0 ? h.hp / derive(h).maxHp : 2 }))
      .sort((a, b) => a.r - b.r)[0];
    if (!low || low.r > 0.7) break;
    if (healer >= 0) {
      const many = s.party.filter((h) => h.hp > 0 && h.hp / derive(h).maxHp < 0.7).length >= 3;
      if (many && castField(s, healer, 'soinGroupe').ok) continue;
      if (castField(s, healer, 'soin', low.i).ok) continue;
    }
    if (low.r < 0.35 && useField(s, 'soin', low.i).ok) continue;
    break;
  }
  if (s.lantern.lueur < 20 && s.consumables.huile > 0) useField(s, 'huile');
}

/** Voisins atteignables d’une case, téléporteurs compris. */
function neighbours(s: GameState, f: Floor, p: Pos): Pos[] {
  const out: Pos[] = [];
  const prog = progressOf(s, f);
  for (let d = 0; d < 4; d++) {
    const nx = p.x + (DIR_DX[d] ?? 0);
    const ny = p.y + (DIR_DY[d] ?? 0);
    const b = blockAt(s, f, nx, ny);
    if (b === 'wall' || b === 'water' || b === 'gate') continue;
    if (b === 'lock' && !s.keys.includes(`f${f.id}`)) continue;
    if (b === 'secret') continue;
    const o = f.objects.get(cellKey(nx, ny));
    if (o?.obj.kind === 'teleport') out.push({ x: o.obj.to[0], y: o.obj.to[1] });
    else out.push({ x: nx, y: ny });
    void prog;
  }
  return out;
}

/** Recherche en largeur : première case du chemin vers une cible. */
function bfs(s: GameState, f: Floor, from: Pos, goal: (p: Pos) => boolean): { first: Pos; dist: number; target: Pos } | null {
  const key = (p: Pos) => p.y * f.w + p.x;
  const prev = new Map<number, number>();
  const dist = new Map<number, number>([[key(from), 0]]);
  const q: Pos[] = [from];
  while (q.length) {
    const p = q.shift() as Pos;
    if ((p.x !== from.x || p.y !== from.y) && goal(p)) {
      let cur = key(p);
      while (prev.get(cur) !== key(from)) cur = prev.get(cur) as number;
      // la première étape : la case voisine physique (les téléporteurs déplacent)
      const fx = cur % f.w;
      const fy = Math.floor(cur / f.w);
      return { first: { x: fx, y: fy }, dist: dist.get(key(p)) ?? 0, target: p };
    }
    for (const n of neighbours(s, f, p)) {
      const k = key(n);
      if (dist.has(k)) continue;
      dist.set(k, (dist.get(key(p)) ?? 0) + 1);
      prev.set(k, key(p));
      q.push(n);
    }
  }
  return null;
}

/** Direction pour aller de `a` vers la case voisine `b` (ou vers le téléporteur qui y mène). */
function stepDir(s: GameState, f: Floor, a: Pos, b: Pos): Dir | null {
  for (let d = 0; d < 4; d++) {
    const nx = a.x + (DIR_DX[d] ?? 0);
    const ny = a.y + (DIR_DY[d] ?? 0);
    if (nx === b.x && ny === b.y) return d as Dir;
    const o = f.objects.get(cellKey(nx, ny));
    if (o?.obj.kind === 'teleport' && o.obj.to[0] === b.x && o.obj.to[1] === b.y) return d as Dir;
  }
  void s;
  return null;
}

export function botTargets(s: GameState, f: Floor, ready: boolean): ((p: Pos) => boolean)[] {
  const prog = progressOf(s, f);
  const isObj = (p: Pos, kinds: string[]) => {
    const o = f.objects.get(cellKey(p.x, p.y));
    return !!o && kinds.includes(o.obj.kind);
  };
  const chest = (p: Pos) => {
    const k = cellKey(p.x, p.y);
    if (tile(f, p.x, p.y) === 'C') return !prog.chests.includes(k);
    const o = f.objects.get(k);
    return o?.obj.kind === 'chest' && !prog.chests.includes(k);
  };
  const key = (p: Pos) => isObj(p, ['key']) && !prog.pickups.includes(cellKey(p.x, p.y));
  const lever = (p: Pos) => isObj(p, ['lever']) && !prog.levers.includes(cellKey(p.x, p.y));
  const shrine = (p: Pos) => tile(f, p.x, p.y) === 'A' && !prog.shrines.includes(cellKey(p.x, p.y));
  const fixed = (boss: boolean) => (p: Pos) => {
    const o = f.objects.get(cellKey(p.x, p.y));
    return o?.obj.kind === 'fixed' && !!o.obj.boss === boss && !prog.fixed.includes(o.obj.id);
  };
  const secretNext = (p: Pos) => {
    for (let d = 0; d < 4; d++) {
      const nx = p.x + (DIR_DX[d] ?? 0);
      const ny = p.y + (DIR_DY[d] ?? 0);
      if (tile(f, nx, ny) === 'S' && !prog.opened.includes(cellKey(nx, ny))) return true;
    }
    return false;
  };
  const exit = (p: Pos) => tile(f, p.x, p.y) === '>';
  const list = [shrine, key, lever, chest, secretNext];
  if (ready) list.push(fixed(false), fixed(true));
  list.push(exit);
  return list;
}

export function runBot(s: GameState, opts: { maxActions?: number; stopAtFloor?: number; abyssDepth?: number } = {}): BotReport {
  const maxActions = opts.maxActions ?? 400000;
  const rep: BotReport = { finished: false, steps: 0, battles: 0, wipes: 0, levels: [], floorLog: [], actions: 0, reason: '', wipeLog: [] };
  const rng = rngOf(s);
  let lastFloor = 0;
  let wander: Pos | null = null;
  for (; rep.actions < maxActions; rep.actions++) {
    if (s.ended && !opts.abyssDepth) {
      rep.finished = true;
      rep.reason = 'fin';
      break;
    }
    if (opts.abyssDepth && s.abyssBest >= opts.abyssDepth) {
      rep.finished = true;
      rep.reason = 'abîme';
      break;
    }
    if (s.location.kind === 'town') {
      townRoutine(s);
      const wps = waypoints(s);
      const abyss = opts.abyssDepth ? wps.find((w) => w.floor > ABYSS_BASE) : undefined;
      if (abyss) enterFloor(s, ABYSS_BASE + Math.max(1, s.abyssBest));
      else {
        const deepest = wps.filter((w) => w.floor <= LAST_FLOOR).sort((a, b) => b.floor - a.floor)[0];
        if (deepest && deepest.floor > 1) enterFloor(s, deepest.floor, { x: deepest.x, y: deepest.y });
        else enterFloor(s, 1);
      }
      continue;
    }
    const { f, x, y, dir } = here(s);
    if (opts.stopAtFloor && f.id >= opts.stopAtFloor) {
      rep.finished = true;
      rep.reason = 'étage atteint';
      break;
    }
    if (f.id !== lastFloor) {
      rep.floorLog.push({ floor: f.id, level: Math.round(s.party.reduce((a, h) => a + h.level, 0) / s.party.length), steps: s.stats.steps });
      lastFloor = f.id;
    }
    // après la fin, l’Abîme se rejoint par le monte-charge de Morne
    if (opts.abyssDepth && s.ended && !f.abyss) {
      s.location = { kind: 'town' };
      continue;
    }
    patchUp(s);
    if (needTown(s)) {
      if (!useField(s, 'retour').ok) s.location = { kind: 'town' };
      continue;
    }
    const lvl = s.party.reduce((a, h) => a + h.level, 0) / s.party.length;
    const ready = lvl >= f.def.level[1] - (f.abyss ? 0 : 0.5);
    let next: { first: Pos; target: Pos } | null = null;
    for (const goal of botTargets(s, f, ready)) {
      next = bfs(s, f, { x, y }, goal);
      if (next) break;
    }
    // un mur secret juste devant : on l’examine
    const fx = x + (DIR_DX[dir] ?? 0);
    const fy = y + (DIR_DY[dir] ?? 0);
    if (tile(f, fx, fy) === 'S' && blockAt(s, f, fx, fy) === 'secret') {
      examine(s);
      continue;
    }
    if (next && next.target.x === x && next.target.y === y) next = null;
    const atSecret = botSecretFacing(s, f, x, y);
    if (atSecret !== null) {
      if (dir !== atSecret) turnTo(s, atSecret);
      else examine(s);
      continue;
    }
    // pas prêt pour le boss et rien d’autre à faire : on s’entraîne en errant
    const onlyExit = next && tile(f, next.target.x, next.target.y) === '>';
    if ((!next || (onlyExit && !ready)) && !ready) {
      for (let tries = 0; tries < 30; tries++) {
        if (!wander || (wander.x === x && wander.y === y)) wander = { x: rng.int(1, f.w - 2), y: rng.int(1, f.h - 2) };
        const w = wander;
        next = bfs(s, f, { x, y }, (p) => Math.abs(p.x - w.x) + Math.abs(p.y - w.y) <= 2 && !'<>'.includes(tile(f, p.x, p.y)));
        if (next) break;
        wander = null;
      }
    }
    if (!next) {
      rep.reason = `bloqué à l’étage ${f.id} (${x},${y})`;
      break;
    }
    const d = stepDir(s, f, { x, y }, next.first);
    if (d === null) {
      rep.reason = 'direction introuvable';
      break;
    }
    if (d !== dir) {
      turnTo(s, d);
      continue;
    }
    const evs = move(s, 'fwd');
    for (const e of evs) {
      if (e.t === 'battle') {
        rep.battles += 1;
        const out = autoBattle(s, e);
        if (out.result === 'lose') {
          rep.wipes += 1;
          rep.wipeLog.push(`${f.id}${e.req.boss ? 'B' : e.req.fixed ? 'E' : ''}`);
        }
        break;
      }
    }
  }
  rep.steps = s.stats.steps;
  rep.levels = s.party.map((h) => h.level);
  if (!rep.reason) rep.reason = rep.actions >= maxActions ? 'budget épuisé' : rep.reason;
  void lanternCap;
  return rep;
}

function botSecretFacing(s: GameState, f: Floor, x: number, y: number): Dir | null {
  const prog = progressOf(s, f);
  for (let d = 0; d < 4; d++) {
    const nx = x + (DIR_DX[d] ?? 0);
    const ny = y + (DIR_DY[d] ?? 0);
    if (tile(f, nx, ny) === 'S' && !prog.opened.includes(cellKey(nx, ny))) return d as Dir;
  }
  return null;
}

function turnTo(s: GameState, d: Dir): void {
  if (s.location.kind !== 'dungeon') return;
  const cur = s.location.dir;
  if ((cur + 1) % 4 === d) turn(s, 'right');
  else if ((cur + 3) % 4 === d) turn(s, 'left');
  else turn(s, 'back');
}
