import { skill as skillDef, type SkillDef } from '../data/skills';
import type { Battle, Command } from './combat';
import { eff, hasStatus, living, type Fighter } from './fighter';
import type { Rng } from './rng';
import type { ConsumableId } from './types';

/** La mêlée ne peut viser le rang arrière tant que le rang avant tient debout. */
export function reachable(b: Battle, attacker: Fighter, s: SkillDef): Fighter[] {
  const enemySide = attacker.side === 'hero' ? 'foe' : 'hero';
  const foes = living(b.fighters, enemySide);
  if (s.ranged || attacker.ranged || s.kind === 'mag' || s.kind === 'debuff') return foes;
  const front = foes.filter((f) => f.row === 'front');
  return front.length ? front : foes;
}

/** Choix d’action d’un monstre : compétence pondérée et cible. */
export function foeAction(rng: Rng, b: Battle, a: Fighter): { skill: string; target?: string } {
  const allies = living(b.fighters, 'foe');
  const options = a.skills.filter(([id]) => {
    const s = skillDef(id);
    if (s.kind === 'heal') return allies.some((f) => f.hp < f.maxHp * 0.6);
    if (s.kind === 'buff' && s.selfStatus) return !hasStatus(a, s.selfStatus.id);
    return true;
  });
  const pool = options.length ? options : [['attaque', 1] as [string, number]];
  const id = rng.weighted(
    pool.map(([s]) => s),
    pool.map(([s, w]) => (a.enraged && skillDef(s).target === 'enemies' ? w * 1.6 : w)),
  );
  const s = skillDef(id);
  if (s.kind === 'heal') {
    const t = allies.slice().sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
    return { skill: id, target: t?.key };
  }
  if (s.target === 'enemy') {
    const reach = reachable(b, a, s);
    const taunt = reach.find((f) => hasStatus(f, 'provoc'));
    if (taunt && rng.chance(0.7)) return { skill: id, target: taunt.key };
    const weights = reach.map((f) => (f.row === 'front' ? 3 : 1.4) * (f.hp < f.maxHp * 0.3 ? 1.3 : 1));
    const t = reach.length ? rng.weighted(reach, weights) : undefined;
    return { skill: id, target: t?.key };
  }
  return { skill: id };
}

function canPay(a: Fighter, s: SkillDef, lueur: number): boolean {
  return a.mp >= s.cost && (!s.lueur || lueur >= s.lueur + 20);
}

/** Estimation grossière des dégâts d’une compétence offensive. */
function estimate(b: Battle, a: Fighter, s: SkillDef): { value: number; target?: string } {
  const reach = reachable(b, a, s);
  if (!reach.length) return { value: 0 };
  const stat = s.kind === 'phys' ? eff(a, 'atk') : eff(a, 'mag');
  const one = (f: Fighter) => {
    const guard = s.kind === 'phys' ? eff(f, 'def') : eff(f, 'res');
    let v = stat * s.power * (60 / (60 + guard)) * (f.elem[s.elem ?? 'phys'] ?? 1);
    if (s.holy && f.undead) v *= 1 + s.holy;
    if (s.execute && f.hp / f.maxHp < s.execute.below) v *= s.execute.mult;
    if (s.kind === 'phys' && a.row === 'back' && !a.ranged && !s.ranged) v *= 0.55;
    return Math.min(v, f.hp * 1.1);
  };
  if (s.target === 'enemies' || s.target === 'frontRow') {
    const targets = s.target === 'frontRow' ? reach.filter((f) => f.row === reach[0]?.row) : reach;
    const hits = s.hits ?? 1;
    const total = hits > 1 ? (targets.reduce((x, f) => x + one(f), 0) / targets.length) * hits : targets.reduce((x, f) => x + one(f), 0);
    return { value: total };
  }
  // cible unique : on concentre le feu sur la cible la plus entamée
  const best = reach
    .map((f) => ({ f, v: one(f) * (1 + (1 - f.hp / f.maxHp) * 0.5) * (f.boss ? 1.2 : 1) }))
    .sort((x, y) => y.v - x.v)[0];
  return { value: best?.v ?? 0, target: best?.f.key };
}

export interface AutoOpts {
  items: Record<ConsumableId, number>;
  lueur: number;
  /** Combat important : on dépense sans compter. */
  important: boolean;
}

/** Ordre automatique d’un héros (combat auto et bot de test). */
export function heroAuto(b: Battle, a: Fighter, o: AutoOpts): Command {
  const known = a.skills.map(([id]) => skillDef(id));
  const allies = living(b.fighters, 'hero');
  const foes = living(b.fighters, 'foe');
  const ko = b.fighters.filter((f) => f.side === 'hero' && f.hp <= 0);
  const has = (id: string) => known.find((s) => s.id === id && canPay(a, s, o.lueur));
  const lowest = allies.slice().sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
  const healers = allies.filter((f) => f.skills.some(([id]) => id === 'soin') && f.mp >= 4);

  // 1. Relever les tombés
  if (ko.length) {
    if (has('releve')) return { actor: a.key, kind: 'skill', skill: 'releve', target: ko[0]?.key };
    if (o.items.braise > 0 && (!healers.length || a.skills.every(([id]) => id !== 'releve'))) return { actor: a.key, kind: 'item', item: 'braise', target: ko[0]?.key };
  }
  // 2. Soins
  const hurt = allies.filter((f) => f.hp < f.maxHp * 0.55);
  if (hurt.length >= 2 && has('soinGroupe')) return { actor: a.key, kind: 'skill', skill: 'soinGroupe' };
  if (lowest && lowest.hp < lowest.maxHp * 0.5 && has('soin')) return { actor: a.key, kind: 'skill', skill: 'soin', target: lowest.key };
  if (hurt.length >= 3 && has('purifier')) return { actor: a.key, kind: 'skill', skill: 'purifier' };
  if (!healers.length && lowest && lowest.hp < lowest.maxHp * 0.4 && (o.important || lowest.hp < lowest.maxHp * 0.3)) {
    if (o.items.grandSoin > 0 && lowest.hp < lowest.maxHp * 0.3) return { actor: a.key, kind: 'item', item: 'grandSoin', target: lowest.key };
    if (o.items.soin > 0) return { actor: a.key, kind: 'item', item: 'soin', target: lowest.key };
  }
  if (a.hp < a.maxHp * 0.3 && !healers.length) {
    if (o.items.grandSoin > 0) return { actor: a.key, kind: 'item', item: 'grandSoin', target: a.key };
    if (o.items.soin > 0) return { actor: a.key, kind: 'item', item: 'soin', target: a.key };
  }
  if (lowest && lowest.hp < lowest.maxHp * 0.25 && !healers.length && o.items.soin > 0) return { actor: a.key, kind: 'item', item: 'soin', target: lowest.key };
  // Ferveur à sec pour le soigneur en combat important
  if (o.important && a.skills.some(([id]) => id === 'soin') && a.mp < 6 && o.items.ferveur > 0) return { actor: a.key, kind: 'item', item: 'ferveur', target: a.key };
  // 3. Soutien
  const bigFight = o.important || foes.length >= 3;
  if (has('provocation') && !hasStatus(a, 'provoc') && (bigFight || foes.length >= 2)) return { actor: a.key, kind: 'skill', skill: 'provocation' };
  if (o.important && has('bastion') && !allies.some((f) => hasStatus(f, 'bouclier'))) return { actor: a.key, kind: 'skill', skill: 'bastion' };
  if (o.important && has('rempart') && !allies.some((f) => hasStatus(f, 'rempart'))) return { actor: a.key, kind: 'skill', skill: 'rempart' };
  if (o.important && has('benediction') && !allies.some((f) => hasStatus(f, 'regen'))) return { actor: a.key, kind: 'skill', skill: 'benediction' };
  if (o.important && has('voileArcane') && !allies.some((f) => hasStatus(f, 'bouclier')) && b.round > 1) return { actor: a.key, kind: 'skill', skill: 'voileArcane' };
  if (o.important && has('malediction') && foes.some((f) => f.boss && !hasStatus(f, 'affaibli'))) return { actor: a.key, kind: 'skill', skill: 'malediction' };
  if (o.important && has('elixirGuerre') && !allies.some((f) => hasStatus(f, 'force'))) return { actor: a.key, kind: 'skill', skill: 'elixirGuerre' };
  if (o.important && has('fureur') && !hasStatus(a, 'force')) return { actor: a.key, kind: 'skill', skill: 'fureur' };
  // 4. Attaque : meilleur rapport dégâts / coût
  const mpRatio = a.mp / Math.max(1, a.maxMp);
  const thrift = o.important ? 0.4 : mpRatio > 0.6 ? 1.2 : 3;
  let best: { cmd: Command; score: number } | null = null;
  for (const s of known) {
    if (!['phys', 'mag'].includes(s.kind) || !canPay(a, s, o.lueur)) continue;
    if (s.lueur && !o.important) continue;
    const e = estimate(b, a, s);
    const score = e.value - s.cost * thrift * (1 + a.level * 0.08);
    if (!best || score > best.score) best = { cmd: { actor: a.key, kind: 'skill', skill: s.id, target: e.target }, score };
  }
  if (best) return best.cmd;
  return { actor: a.key, kind: 'skill', skill: 'attaque', target: foes[0]?.key };
}
