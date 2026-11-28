import { CONSUMABLES } from '../data/items';
import { applyDamage, type Battle, type BattleCtx, type BattleEvent } from './battleCore';
import { living, NEGATIVE, type Fighter } from './fighter';
import type { ConsumableId } from './types';

/* Consommables utilisés en combat. */

export function cleanse(t: Fighter, ev: BattleEvent[]): void {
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
