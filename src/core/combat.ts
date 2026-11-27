import { CONSUMABLES } from '../data/items';
import { skill as skillDef, type SkillDef } from '../data/skills';
import { addStatus, eff, foeFighter, hasStatus, heroFighter, living, NEGATIVE, type Fighter } from './fighter';
import type { Rng } from './rng';
import { foeAction, reachable } from './tactics';
import type { ConsumableId, Difficulty, Elem, Hero } from './types';

export type Command =
  | { actor: string; kind: 'skill'; skill: string; target?: string }
  | { actor: string; kind: 'defend' }
  | { actor: string; kind: 'item'; item: ConsumableId; target?: string };

export type BattleEvent =
  | { t: 'act'; actor: string; label: string; skill?: string }
  | { t: 'dmg'; target: string; amount: number; crit: boolean; weak: boolean; resist: boolean; elem: Elem; absorbed: number }
  | { t: 'heal'; target: string; amount: number }
  | { t: 'mp'; target: string; amount: number }
  | { t: 'miss'; target: string }
  | { t: 'status'; target: string; status: string; on: boolean }
  | { t: 'ko'; target: string }
  | { t: 'revive'; target: string }
  | { t: 'text'; msg: string }
  | { t: 'flee'; ok: boolean }
  | { t: 'gold'; amount: number }
  | { t: 'end'; result: 'win' | 'lose' | 'fled' };

export interface Battle {
  fighters: Fighter[];
  round: number;
  result: null | 'win' | 'lose' | 'fled';
  boss: boolean;
  canFlee: boolean;
  ambush: 'heroes' | 'foes' | null;
  goldStolen: number;
  encounter: string;
}

export interface BattleCtx {
  rng: Rng;
  /** Consomme un objet si disponible. */
  useItem: (id: ConsumableId) => boolean;
  /** Dépense de la lueur si disponible. */
  spendLueur: (n: number) => boolean;
  /** Lanterne éteinte : malus de précision pour l’équipe. */
  dark: boolean;
}

export function createBattle(party: Hero[], foes: { id: string; level?: number }[], diff: Difficulty, opts: { ambush?: Battle['ambush']; encounter?: string } = {}): Battle {
  const fighters: Fighter[] = party.map((h, i) => heroFighter(h, i));
  foes.forEach((f, i) => fighters.push(foeFighter(f.id, i, diff, f.level)));
  const boss = fighters.some((f) => f.boss);
  return { fighters, round: 0, result: null, boss, canFlee: !boss, ambush: opts.ambush ?? null, goldStolen: 0, encounter: opts.encounter ?? '' };
}

export { reachable };
export const byKey = (b: Battle, key: string): Fighter | undefined => b.fighters.find((f) => f.key === key);

/** Écrit les PV/FE de fin de combat dans les héros. */
export function writeBack(b: Battle, party: Hero[]): void {
  for (const f of b.fighters) {
    if (f.side !== 'hero') continue;
    const h = party[f.heroIdx];
    if (!h) continue;
    h.hp = Math.max(0, Math.round(f.hp));
    h.mp = Math.max(0, Math.round(f.mp));
  }
}

function hitChance(ctx: BattleCtx, a: Fighter, d: Fighter, s: SkillDef): number {
  if (s.id === 'tirPrecis' || s.id === 'coupMortel') return 1;
  let p = s.kind === 'phys' ? 0.94 : 0.97;
  p += (eff(a, 'spd') - eff(d, 'spd')) * 0.004;
  if (hasStatus(a, 'aveugle')) p -= 0.4;
  const esq = hasStatus(d, 'esquive');
  if (esq) p -= esq.power;
  if (a.side === 'hero' && ctx.dark) p -= 0.15;
  if (hasStatus(d, 'sommeil') || hasStatus(d, 'etourdi')) p = 1;
  return Math.max(0.15, Math.min(0.99, p));
}

function applyDamage(b: Battle, ev: BattleEvent[], d: Fighter, raw: number, elem: Elem, crit: boolean, weak: boolean, resist: boolean): number {
  let amount = Math.max(1, Math.round(raw));
  let absorbed = 0;
  const shield = hasStatus(d, 'bouclier');
  if (shield) {
    absorbed = Math.min(shield.power, amount);
    shield.power -= absorbed;
    amount -= absorbed;
    if (shield.power <= 0) {
      d.statuses = d.statuses.filter((s) => s !== shield);
      ev.push({ t: 'status', target: d.key, status: 'bouclier', on: false });
    }
  }
  d.hp = Math.max(0, d.hp - amount);
  ev.push({ t: 'dmg', target: d.key, amount, crit, weak, resist, elem, absorbed });
  if (hasStatus(d, 'sommeil') && amount > 0) {
    d.statuses = d.statuses.filter((s) => s.id !== 'sommeil');
    ev.push({ t: 'status', target: d.key, status: 'sommeil', on: false });
  }
  if (d.hp <= 0) {
    d.statuses = [];
    ev.push({ t: 'ko', target: d.key });
  } else if (d.boss && !d.enraged && d.hp < d.maxHp * 0.5) {
    d.enraged = true;
    ev.push({ t: 'text', msg: `${d.name} entre dans une rage terrible !` });
  }
  void b;
  return amount;
}

function tryStatus(ctx: BattleCtx, ev: BattleEvent[], target: Fighter, st: NonNullable<SkillDef['status']>, caster: Fighter): void {
  if (target.hp <= 0) return;
  let chance = st.chance;
  const negative = NEGATIVE.includes(st.id);
  if (negative && target.boss) chance *= st.id === 'etourdi' || st.id === 'sommeil' ? 0.15 : 0.6;
  if (negative && target.side === 'hero' && st.id === 'poison') chance *= target.elem.poison ?? 1;
  if (!ctx.rng.chance(chance)) return;
  let power = st.power ?? 0;
  if (st.id === 'bouclier') power = Math.round((caster.mag * 1.1 + caster.level * 3 + 12) * (power || 1));
  const had = !!hasStatus(target, st.id);
  addStatus(target, st.id, st.turns, power);
  if (!had) ev.push({ t: 'status', target: target.key, status: st.id, on: true });
}

function damageOf(ctx: BattleCtx, a: Fighter, d: Fighter, s: SkillDef, mult: number): { raw: number; crit: boolean; weak: boolean; resist: boolean; elem: Elem } {
  const elem: Elem = s.elem ?? 'phys';
  const physical = s.kind === 'phys';
  const power = physical ? eff(a, 'atk') : eff(a, 'mag');
  const guard = physical ? eff(d, 'def') : eff(d, 'res');
  let raw = power * s.power * mult * (60 / (60 + guard)) * ctx.rng.spread(0.1);
  if (physical && a.side === 'hero' && a.row === 'back' && !a.ranged && !s.ranged) raw *= 0.55;
  const em = d.elem[elem] ?? 1;
  raw *= em;
  if (s.holy && d.undead) raw *= 1 + s.holy;
  if (s.execute && d.hp / d.maxHp < s.execute.below) raw *= s.execute.mult;
  let crit = false;
  if (physical) {
    const chance = s.id === 'coupMortel' ? 100 : a.crit + (s.id === 'tirPrecis' ? 25 : 0);
    if (ctx.rng.chance(chance / 100)) {
      crit = true;
      raw *= 1.6;
    }
  }
  if (d.defending) raw *= 0.5;
  return { raw, crit, weak: em > 1, resist: em < 1, elem };
}

function pickTargets(ctx: BattleCtx, b: Battle, a: Fighter, s: SkillDef, chosen?: string): Fighter[] {
  const allies = living(b.fighters, a.side);
  switch (s.target) {
    case 'self':
      return [a];
    case 'allies':
      return allies;
    case 'koAlly': {
      const ko = b.fighters.filter((f) => f.side === a.side && f.hp <= 0);
      const c = ko.find((f) => f.key === chosen);
      return c ? [c] : ko.slice(0, 1);
    }
    case 'ally': {
      const c = allies.find((f) => f.key === chosen);
      if (c) return [c];
      return allies.slice().sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp).slice(0, 1);
    }
    case 'enemies':
      return living(b.fighters, a.side === 'hero' ? 'foe' : 'hero');
    case 'frontRow': {
      const reach = reachable(b, a, { ...s, ranged: false });
      return reach.filter((f) => f.row === (reach[0]?.row ?? 'front'));
    }
    case 'enemy': {
      const reach = reachable(b, a, s);
      const c = reach.find((f) => f.key === chosen);
      if (c) return [c];
      if (!reach.length) return [];
      return [reach[Math.floor(ctx.rng.next() * reach.length)] as Fighter];
    }
  }
}

/** Exécute une compétence (héros comme monstres). */
export function perform(ctx: BattleCtx, b: Battle, a: Fighter, s: SkillDef, chosen: string | undefined, ev: BattleEvent[]): void {
  if (s.lueur && !ctx.spendLueur(s.lueur)) {
    ev.push({ t: 'text', msg: 'La lanterne n’a plus assez de lueur.' });
    return;
  }
  if (a.side === 'hero' && s.cost > 0) {
    if (a.mp < s.cost) {
      ev.push({ t: 'text', msg: `${a.name} manque de Ferveur.` });
      s = skillDef('attaque');
    } else a.mp -= s.cost;
  }
  ev.push({ t: 'act', actor: a.key, label: s.name, skill: s.id });
  if (s.selfStatus) tryStatus(ctx, ev, a, s.selfStatus, a);
  let targets = pickTargets(ctx, b, a, s, chosen);
  const hits = s.hits ?? 1;
  if (hits > 1) {
    const pool = targets;
    targets = [];
    for (let i = 0; i < hits && pool.length; i++) targets.push(pool[Math.floor(ctx.rng.next() * pool.length)] as Fighter);
  }
  for (const t of targets) {
    if (s.kind === 'revive') {
      if (t.hp > 0) continue;
      t.hp = Math.max(1, Math.round(t.maxHp * s.power));
      ev.push({ t: 'revive', target: t.key });
      ev.push({ t: 'heal', target: t.key, amount: t.hp });
      continue;
    }
    if (t.hp <= 0) continue;
    if (s.kind === 'heal') {
      const amt = Math.round((eff(a, 'mag') * s.power + a.level * 2 + 8) * ctx.rng.spread(0.08));
      const before = t.hp;
      t.hp = Math.min(t.maxHp, t.hp + amt);
      ev.push({ t: 'heal', target: t.key, amount: Math.round(t.hp - before) });
      if (s.cleanse) cleanse(t, ev);
      continue;
    }
    if (s.kind === 'buff') {
      if (s.status) tryStatus(ctx, ev, t, { ...s.status, power: s.status.id === 'bouclier' ? s.power : s.status.power }, a);
      if (s.id === 'benediction') tryStatus(ctx, ev, t, { id: 'force', chance: 1, turns: 4, power: 0.2 }, a);
      continue;
    }
    if (s.kind === 'debuff') {
      if (s.status) tryStatus(ctx, ev, t, s.status, a);
      continue;
    }
    if (!ctx.rng.chance(hitChance(ctx, a, t, s))) {
      ev.push({ t: 'miss', target: t.key });
      continue;
    }
    const dm = damageOf(ctx, a, t, s, hits > 1 ? 1 : 1);
    const dealt = applyDamage(b, ev, t, dm.raw, dm.elem, dm.crit, dm.weak, dm.resist);
    const drain = (s.drain ?? 0) + (s.kind === 'phys' ? a.vol / 100 : 0);
    if (drain > 0 && a.hp > 0) {
      const amt = Math.round(dealt * drain);
      if (amt > 0) {
        a.hp = Math.min(a.maxHp, a.hp + amt);
        ev.push({ t: 'heal', target: a.key, amount: amt });
      }
    }
    if (s.steal && a.side === 'hero') {
      const g = Math.round(s.steal * t.level * ctx.rng.spread(0.3));
      b.goldStolen += g;
      ev.push({ t: 'gold', amount: g });
    }
    if (s.status) tryStatus(ctx, ev, t, s.status, a);
  }
}

function cleanse(t: Fighter, ev: BattleEvent[]): void {
  const neg = t.statuses.filter((s) => NEGATIVE.includes(s.id));
  t.statuses = t.statuses.filter((s) => !NEGATIVE.includes(s.id));
  for (const s of neg) ev.push({ t: 'status', target: t.key, status: s.id, on: false });
}

/** Utilise un consommable en combat. */
export function useItemInBattle(ctx: BattleCtx, b: Battle, a: Fighter, id: ConsumableId, chosen: string | undefined, ev: BattleEvent[]): void {
  if (!ctx.useItem(id)) {
    ev.push({ t: 'text', msg: `Plus de ${CONSUMABLES[id].name.toLowerCase()} !` });
    return;
  }
  ev.push({ t: 'act', actor: a.key, label: CONSUMABLES[id].name });
  const allies = b.fighters.filter((f) => f.side === a.side);
  const target = allies.find((f) => f.key === chosen) ?? a;
  switch (id) {
    case 'soin':
    case 'grandSoin': {
      if (target.hp <= 0) return;
      const amt = id === 'soin' ? Math.round(target.maxHp * 0.45) : target.maxHp;
      const before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + amt);
      ev.push({ t: 'heal', target: target.key, amount: target.hp - before });
      return;
    }
    case 'ferveur': {
      if (target.hp <= 0) return;
      const amt = Math.round(target.maxMp * 0.5);
      target.mp = Math.min(target.maxMp, target.mp + amt);
      ev.push({ t: 'mp', target: target.key, amount: amt });
      return;
    }
    case 'sel':
      for (const f of living(b.fighters, a.side)) cleanse(f, ev);
      return;
    case 'braise': {
      const ko = allies.find((f) => f.key === chosen && f.hp <= 0) ?? allies.find((f) => f.hp <= 0);
      if (!ko) return;
      ko.hp = Math.round(ko.maxHp * 0.4);
      ev.push({ t: 'revive', target: ko.key });
      ev.push({ t: 'heal', target: ko.key, amount: ko.hp });
      return;
    }
    case 'bombe':
      for (const f of living(b.fighters, a.side === 'hero' ? 'foe' : 'hero')) {
        const raw = (30 + a.level * 9) * (f.elem.feu ?? 1) * ctx.rng.spread(0.1);
        applyDamage(b, ev, f, raw, 'feu', false, (f.elem.feu ?? 1) > 1, (f.elem.feu ?? 1) < 1);
      }
      return;
    default:
      return;
  }
}

/** Tentative de fuite de toute l’équipe. */
export function tryFlee(ctx: BattleCtx, b: Battle): boolean {
  if (!b.canFlee) return false;
  const h = living(b.fighters, 'hero');
  const f = living(b.fighters, 'foe');
  const avg = (xs: Fighter[]) => xs.reduce((s, x) => s + eff(x, 'spd'), 0) / Math.max(1, xs.length);
  const p = Math.max(0.25, Math.min(0.9, 0.55 + (avg(h) - avg(f)) * 0.02));
  return ctx.rng.chance(p);
}

/**
 * Résout un tour complet. `cmds` contient l’ordre de chaque héros vivant ;
 * `flee` remplace tous les ordres par une tentative de fuite.
 */
export function resolveRound(ctx: BattleCtx, b: Battle, cmds: Command[], flee = false): BattleEvent[] {
  const ev: BattleEvent[] = [];
  if (b.result) return ev;
  b.round += 1;
  const skipHeroes = b.round === 1 && b.ambush === 'foes';
  const skipFoes = b.round === 1 && b.ambush === 'heroes';
  for (const f of b.fighters) f.defending = false;
  if (flee) {
    const ok = tryFlee(ctx, b);
    ev.push({ t: 'flee', ok });
    if (ok) {
      b.result = 'fled';
      ev.push({ t: 'end', result: 'fled' });
      return ev;
    }
  }
  const order = b.fighters
    .filter((f) => f.hp > 0)
    .map((f) => ({ f, init: eff(f, 'spd') * ctx.rng.spread(0.18) + (cmds.find((c) => c.actor === f.key)?.kind === 'defend' ? 1000 : 0) }))
    .sort((x, y) => y.init - x.init)
    .map((x) => x.f);
  for (const c of cmds) if (c.kind === 'defend') {
    const f = byKey(b, c.actor);
    if (f) f.defending = true;
  }
  for (const a of order) {
    if (b.result || a.hp <= 0) continue;
    if ((a.side === 'hero' && (skipHeroes || flee)) || (a.side === 'foe' && skipFoes)) continue;
    const stun = hasStatus(a, 'etourdi') ?? hasStatus(a, 'sommeil');
    if (stun) {
      ev.push({ t: 'text', msg: `${a.name} ne peut pas agir.` });
      if (stun.id === 'etourdi') a.statuses = a.statuses.filter((s) => s !== stun);
      continue;
    }
    if (a.side === 'hero') {
      const c = cmds.find((x) => x.actor === a.key);
      if (!c || c.kind === 'defend') {
        if (c) {
          const gain = Math.round(a.maxMp * 0.08) + 1;
          a.mp = Math.min(a.maxMp, a.mp + gain);
          ev.push({ t: 'act', actor: a.key, label: 'Défense' });
        }
        continue;
      }
      if (c.kind === 'item') useItemInBattle(ctx, b, a, c.item, c.target, ev);
      else perform(ctx, b, a, skillDef(c.skill), c.target, ev);
    } else {
      const act = foeAction(ctx.rng, b, a);
      perform(ctx, b, a, skillDef(act.skill), act.target, ev);
    }
    checkEnd(b, ev);
  }
  if (!b.result) endOfRound(b, ev);
  checkEnd(b, ev);
  return ev;
}

function endOfRound(b: Battle, ev: BattleEvent[]): void {
  for (const f of b.fighters) {
    if (f.hp <= 0) continue;
    for (const s of f.statuses) {
      if (s.id === 'poison' || s.id === 'brulure') {
        const pct = f.boss ? s.power * 0.35 : s.power;
        const dmg = Math.max(1, Math.round(f.maxHp * pct));
        applyDamage(b, ev, f, dmg, s.id === 'poison' ? 'poison' : 'feu', false, false, false);
        if (f.hp <= 0) break;
      }
      if (s.id === 'regen') {
        const amt = Math.round(f.maxHp * s.power);
        f.hp = Math.min(f.maxHp, f.hp + amt);
        ev.push({ t: 'heal', target: f.key, amount: amt });
      }
    }
    if (f.hp <= 0) continue;
    if (f.side === 'hero' && f.regen > 0) f.mp = Math.min(f.maxMp, f.mp + f.regen);
    for (const s of f.statuses) if (s.id !== 'bouclier' || s.turns > 0) s.turns -= 1;
    const expired = f.statuses.filter((s) => s.turns <= 0 && s.id !== 'etourdi');
    f.statuses = f.statuses.filter((s) => s.turns > 0 || s.id === 'etourdi');
    for (const s of expired) ev.push({ t: 'status', target: f.key, status: s.id, on: false });
  }
}

function checkEnd(b: Battle, ev: BattleEvent[]): void {
  if (b.result) return;
  if (!living(b.fighters, 'foe').length) {
    b.result = 'win';
    ev.push({ t: 'end', result: 'win' });
  } else if (!living(b.fighters, 'hero').length) {
    b.result = 'lose';
    ev.push({ t: 'end', result: 'lose' });
  }
}

export function battleRewards(b: Battle): { xp: number; gold: number } {
  const foes = b.fighters.filter((f) => f.side === 'foe');
  return {
    xp: foes.reduce((s, f) => s + f.xp, 0),
    gold: foes.reduce((s, f) => s + f.gold, 0) + b.goldStolen,
  };
}
