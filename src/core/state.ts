import { CLASSES } from '../data/classes';
import { CONSUMABLE_IDS } from '../data/items';
import { createHero, derive } from './heroes';
import { plainItem, rollItem, makeUnique } from './items';
import { Rng } from './rng';
import type { ClassId, ConsumableId, Difficulty, GameState, Item, Rarity } from './types';

/** Générateur lié à l’état : chaque tirage avance la graine sauvegardée. */
export class StateRng extends Rng {
  constructor(private readonly s: GameState) {
    super(s.rng);
  }
  override next(): number {
    const v = super.next();
    this.s.rng = this.state;
    return v;
  }
}

export const rngOf = (s: GameState): Rng => new StateRng(s);

export function newUid(s: GameState): number {
  s.nextUid += 1;
  return s.nextUid;
}

const STARTER: Record<ClassId, [string, string, string?]> = {
  lame: ['epee', 'cuir'],
  gardien: ['masse', 'plates', 'heaume'],
  rodeuse: ['arc', 'cuir', 'capuche'],
  lumen: ['masse', 'robe'],
  arcaniste: ['baton', 'robe'],
  cendreur: ['encensoir', 'robe', 'capuche'],
};

export interface NewGameOpts {
  seed: number;
  party: { cls: ClassId; name: string }[];
  difficulty?: Difficulty;
}

export function newGame(o: NewGameOpts): GameState {
  const consumables = Object.fromEntries(CONSUMABLE_IDS.map((id) => [id, 0])) as Record<ConsumableId, number>;
  consumables.soin = 5;
  consumables.huile = 2;
  consumables.retour = 1;
  const s: GameState = {
    seed: o.seed >>> 0,
    rng: o.seed >>> 0,
    nextUid: 0,
    party: [],
    bag: [],
    gold: 120,
    shards: 0,
    consumables,
    keys: [],
    lantern: { lueur: 150, capLvl: 0, effLvl: 0 },
    location: { kind: 'town' },
    floors: {},
    maxFloor: 0,
    wicks: 0,
    flags: {},
    stats: { steps: 0, battles: 0, kills: 0, wipes: 0, chests: 0, playTime: 0, goldEarned: 0 },
    stepsSinceFight: 0,
    abyssBest: 0,
    ended: false,
    difficulty: o.difficulty ?? 'normal',
    shop: [],
    paid: [],
    abyssSeed: o.seed >>> 0,
  };
  o.party.slice(0, 4).forEach((p, i) => {
    const h = createHero(i, p.name.trim().slice(0, 14) || CLASSES[p.cls].names[0] || 'Héros', p.cls);
    const [w, a, head] = STARTER[p.cls];
    h.equip.arme = plainItem(newUid(s), w, 1);
    h.equip.armure = plainItem(newUid(s), a, 1);
    if (head) h.equip.tete = plainItem(newUid(s), head, 1);
    const d = derive(h);
    h.hp = d.maxHp;
    h.mp = d.maxMp;
    s.party.push(h);
  });
  // rangs : deux devant, deux derrière, en respectant les préférences
  arrangeRows(s);
  return s;
}

/** Garde exactement deux héros au rang avant quand c’est possible. */
export function arrangeRows(s: GameState): void {
  const front = s.party.filter((h) => h.row === 'front');
  if (front.length > 2) front.slice(2).forEach((h) => (h.row = 'back'));
  if (front.length < 2) {
    const sturdy = s.party
      .filter((h) => h.row === 'back')
      .sort((a, b) => derive(b).maxHp - derive(a).maxHp)
      .slice(0, 2 - front.length);
    sturdy.forEach((h) => (h.row = 'front'));
  }
}

export const lanternCap = (s: GameState): number => 150 + s.lantern.capLvl * 50;

/** Consommation de lueur par pas, réduite par les améliorations et l’équipement. */
export function lueurPerStep(s: GameState): number {
  const gear = Math.max(0, ...s.party.filter((h) => h.hp > 0).map((h) => derive(h).lueur));
  return Math.max(0.25, 1 * (1 - s.lantern.effLvl * 0.12) * (1 - gear / 100));
}

export const isDark = (s: GameState): boolean => s.lantern.lueur <= 0;

/** Palier d’objets trouvé à un étage. */
export function tierForFloor(floor: number): number {
  if (floor > 100) return 8;
  return Math.max(1, Math.min(8, Math.ceil(floor * 0.62)));
}

export function addItem(s: GameState, it: Item): void {
  s.bag.push(it);
}

export const BAG_LIMIT = 60;

/** Butin d’un coffre ou d’un combat. */
export function lootItem(s: GameState, floor: number, opts: { rarity?: Rarity; luck?: number; unique?: string } = {}): Item {
  const rng = rngOf(s);
  if (opts.unique) return makeUnique(newUid(s), opts.unique);
  const tier = tierForFloor(floor) + (rng.chance(0.15) ? 1 : 0);
  return rollItem(rng, newUid(s), tier, { ...(opts.rarity !== undefined ? { rarity: opts.rarity } : {}), luck: opts.luck ?? 0 });
}

export function avgLevel(s: GameState): number {
  return s.party.reduce((a, h) => a + h.level, 0) / Math.max(1, s.party.length);
}

export function partyAlive(s: GameState): boolean {
  return s.party.some((h) => h.hp > 0);
}

/** Soigne toute l’équipe (repos à l’auberge, autel, fin de chapitre). */
export function fullRest(s: GameState, revive = false): void {
  for (const h of s.party) {
    if (h.hp <= 0 && !revive) continue;
    const d = derive(h);
    h.hp = d.maxHp;
    h.mp = d.maxMp;
  }
}
