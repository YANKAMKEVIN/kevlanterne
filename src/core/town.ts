import { BOUNTIES } from '../data/bounties';
import { CONSUMABLES } from '../data/items';
import { ABYSS_BASE, LAST_FLOOR } from '../data/floors';
import { derive, SLOTS } from './heroes';
import { baseOf, canEquip, itemValue, MAX_PLUS, plainItem, rollItem, sellValue, upgradeCost } from './items';
import { getFloor } from './floor';
import { avgLevel, BAG_LIMIT, lanternCap, newUid, rngOf, tierForFloor } from './state';
import type { ConsumableId, GameState, Item, Slot } from './types';
import { cellKey } from './types';

export type Result = { ok: true; msg: string } | { ok: false; msg: string };
const ok = (msg: string): Result => ({ ok: true, msg });
const no = (msg: string): Result => ({ ok: false, msg });

/** Arrivée à Morne : lanterne remplie, fontaines rechargées, boutique renouvelée, primes payées. */
export function arriveInTown(s: GameState): string[] {
  const msgs: string[] = [];
  s.location = { kind: 'town' };
  s.lantern.lueur = lanternCap(s);
  for (const p of Object.values(s.floors)) p.fountains = [];
  restockShop(s);
  for (const b of BOUNTIES) {
    if (s.paid.includes(b.id)) continue;
    const p = s.floors[String(b.floor)];
    if (p?.fixed.includes(b.id)) {
      s.paid.push(b.id);
      s.gold += b.gold;
      s.shards += b.shards;
      s.stats.goldEarned += b.gold;
      msgs.push(`Prime « ${b.title} » payée : ${b.gold} or et ${b.shards} éclat${b.shards > 1 ? 's' : ''} de lueur.`);
    }
  }
  return msgs;
}

export function shopTier(s: GameState): number {
  return Math.max(1, tierForFloor(Math.max(1, s.maxFloor)));
}

export function restockShop(s: GameState): void {
  const rng = rngOf(s);
  const t = shopTier(s);
  const stock: Item[] = [];
  // une pièce de base par classe présente, puis du hasard
  const wanted = new Set<string>();
  for (const h of s.party) {
    const w = h.equip.arme;
    if (w) wanted.add(w.base);
    const a = h.equip.armure;
    if (a) wanted.add(a.base);
  }
  for (const b of wanted) stock.push(plainItem(newUid(s), b, t));
  while (stock.length < 10) stock.push(rollItem(rng, newUid(s), t + (rng.chance(0.2) ? 1 : 0) - (rng.chance(0.2) ? 1 : 0), { luck: 0.5 }));
  s.shop = stock.map((it) => ({ ...it, tier: Math.max(1, it.tier) }));
}

export const innCost = (s: GameState): number => Math.round(8 + avgLevel(s) * 5);

export function rest(s: GameState): Result {
  const cost = s.gold >= innCost(s) ? innCost(s) : 0;
  s.gold -= cost;
  for (const h of s.party) {
    if (h.hp <= 0) continue;
    const d = derive(h);
    h.hp = d.maxHp;
    h.mp = d.maxMp;
  }
  return ok(cost ? `Une nuit à La Mèche Courte (${cost} or). Forces restaurées.` : 'L’aubergiste vous laisse dormir à crédit. Forces restaurées.');
}

export const reviveCost = (level: number): number => 25 + level * 18;

export function revive(s: GameState, idx: number): Result {
  const h = s.party[idx];
  if (!h || h.hp > 0) return no('Ce héros est debout.');
  const c = reviveCost(h.level);
  if (s.gold < c) return no(`Il faut ${c} or pour la cérémonie.`);
  s.gold -= c;
  const d = derive(h);
  h.hp = d.maxHp;
  h.mp = d.maxMp;
  return ok(`${h.name} revient à la lumière.`);
}

export function lanternUpgradeCost(kind: 'cap' | 'eff', s: GameState): { gold: number; shards: number } | null {
  const lvl = kind === 'cap' ? s.lantern.capLvl : s.lantern.effLvl;
  if (lvl >= 4) return null;
  return { gold: 150 * (lvl + 1) * (lvl + 1), shards: lvl + 1 };
}

export function upgradeLantern(s: GameState, kind: 'cap' | 'eff'): Result {
  const c = lanternUpgradeCost(kind, s);
  if (!c) return no('La lanterne est déjà au sommet de cet art.');
  if (s.gold < c.gold || s.shards < c.shards) return no(`Il faut ${c.gold} or et ${c.shards} éclat(s) de lueur.`);
  s.gold -= c.gold;
  s.shards -= c.shards;
  if (kind === 'cap') s.lantern.capLvl += 1;
  else s.lantern.effLvl += 1;
  s.lantern.lueur = lanternCap(s);
  return ok(kind === 'cap' ? 'Le réservoir de la lanterne est agrandi.' : 'La mèche brûle plus lentement.');
}

export function buyItem(s: GameState, uid: number): Result {
  const i = s.shop.findIndex((x) => x.uid === uid);
  const it = s.shop[i];
  if (!it) return no('Objet introuvable.');
  const price = itemValue(it);
  if (s.gold < price) return no('Pas assez d’or.');
  if (s.bag.length >= BAG_LIMIT) return no('Le sac est plein.');
  s.gold -= price;
  s.shop.splice(i, 1);
  s.bag.push(it);
  return ok(`Acheté : ${it.name}.`);
}

export function sellItem(s: GameState, uid: number): Result {
  const i = s.bag.findIndex((x) => x.uid === uid);
  const it = s.bag[i];
  if (!it) return no('Objet introuvable.');
  s.bag.splice(i, 1);
  const v = sellValue(it);
  s.gold += v;
  return ok(`Vendu : ${it.name} (+${v} or).`);
}

export function buyConsumable(s: GameState, id: ConsumableId, n = 1): Result {
  const c = CONSUMABLES[id];
  const price = c.price * n;
  if (s.gold < price) return no('Pas assez d’or.');
  s.gold -= price;
  s.consumables[id] += n;
  return ok(`Acheté : ${c.name}${n > 1 ? ` ×${n}` : ''}.`);
}

/** Retrouve un objet dans le sac ou sur un héros. */
export function findItem(s: GameState, uid: number): { item: Item; hero?: number; slot?: Slot } | null {
  const b = s.bag.find((x) => x.uid === uid);
  if (b) return { item: b };
  for (const [i, h] of s.party.entries())
    for (const sl of SLOTS) if (h.equip[sl]?.uid === uid) return { item: h.equip[sl] as Item, hero: i, slot: sl };
  return null;
}

export function upgradeItem(s: GameState, uid: number): Result {
  const f = findItem(s, uid);
  if (!f) return no('Objet introuvable.');
  if (f.item.plus >= MAX_PLUS) return no('Impossible d’affûter davantage.');
  const c = upgradeCost(f.item);
  if (s.gold < c) return no(`Il faut ${c} or.`);
  s.gold -= c;
  f.item.plus += 1;
  return ok(`${f.item.name} passe à +${f.item.plus}.`);
}

/** Équipe un objet du sac sur un héros ; l’ancien retourne au sac. */
export function equip(s: GameState, heroIdx: number, uid: number): Result {
  const h = s.party[heroIdx];
  const i = s.bag.findIndex((x) => x.uid === uid);
  const it = s.bag[i];
  if (!h || !it) return no('Introuvable.');
  if (!canEquip(h, it)) return no(`${h.name} ne sait pas utiliser cet objet.`);
  const slot = baseOf(it).slot;
  const old = h.equip[slot];
  s.bag.splice(i, 1);
  if (old) s.bag.push(old);
  h.equip[slot] = it;
  clampHero(s, heroIdx);
  return ok(`${h.name} équipe ${it.name}.`);
}

export function unequip(s: GameState, heroIdx: number, slot: Slot): Result {
  const h = s.party[heroIdx];
  const it = h?.equip[slot];
  if (!h || !it) return no('Rien à retirer.');
  if (s.bag.length >= BAG_LIMIT) return no('Le sac est plein.');
  delete h.equip[slot];
  s.bag.push(it);
  clampHero(s, heroIdx);
  return ok(`${h.name} retire ${it.name}.`);
}

function clampHero(s: GameState, idx: number): void {
  const h = s.party[idx];
  if (!h) return;
  const d = derive(h);
  h.hp = Math.min(h.hp, d.maxHp);
  h.mp = Math.min(h.mp, d.maxMp);
}

export interface Waypoint {
  floor: number;
  x: number;
  y: number;
  label: string;
}

/** Destinations du monte-charge : entrée du puits et autels activés. */
export function waypoints(s: GameState): Waypoint[] {
  const out: Waypoint[] = [{ floor: 1, x: getFloor(1).up.x, y: getFloor(1).up.y, label: 'Entrée du Puits' }];
  for (let id = 1; id <= LAST_FLOOR; id++) {
    const p = s.floors[String(id)];
    if (!p) continue;
    const f = getFloor(id);
    for (const k of p.shrines) {
      const [x, y] = k.split(',').map(Number) as [number, number];
      out.push({ floor: id, x, y, label: `${f.def.name} — autel` });
    }
  }
  if (s.ended) out.push({ floor: ABYSS_BASE + 1, x: -1, y: -1, label: 'L’Abîme (profondeur 1)' });
  return out;
}

export const isShrineCell = (s: GameState, floor: number, x: number, y: number): boolean => !!s.floors[String(floor)]?.shrines.includes(cellKey(x, y));
