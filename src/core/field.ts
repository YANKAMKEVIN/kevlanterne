import { CONSUMABLES } from '../data/items';
import { skill as skillDef } from '../data/skills';
import { derive, knownSkills } from './heroes';
import { lanternCap } from './state';
import type { ConsumableId, GameState } from './types';

export type FieldResult = { ok: boolean; msg: string };

/** Compétences utilisables hors combat. */
export const FIELD_SKILLS = ['soin', 'soinGroupe', 'purifier', 'releve'];

export function fieldSkills(s: GameState, idx: number): string[] {
  const h = s.party[idx];
  if (!h || h.hp <= 0) return [];
  return knownSkills(h).filter((id) => FIELD_SKILLS.includes(id));
}

/** Lance un soin hors combat. */
export function castField(s: GameState, idx: number, skillId: string, target?: number): FieldResult {
  const h = s.party[idx];
  if (!h || h.hp <= 0) return { ok: false, msg: 'Ce héros ne peut pas agir.' };
  if (!fieldSkills(s, idx).includes(skillId)) return { ok: false, msg: 'Compétence indisponible ici.' };
  const sk = skillDef(skillId);
  if (h.mp < sk.cost) return { ok: false, msg: `${h.name} manque de Ferveur.` };
  const d = derive(h);
  const amount = (mx: number) => Math.round(d.mag * sk.power + h.level * 2 + 8 + mx * 0);
  if (skillId === 'releve') {
    const t = s.party[target ?? -1] ?? s.party.find((x) => x.hp <= 0);
    if (!t || t.hp > 0) return { ok: false, msg: 'Personne à relever.' };
    h.mp -= sk.cost;
    t.hp = Math.round(derive(t).maxHp * sk.power);
    return { ok: true, msg: `${t.name} se relève.` };
  }
  const targets = sk.target === 'allies' ? s.party.filter((x) => x.hp > 0) : [s.party[target ?? -1]].filter((x) => x && x.hp > 0);
  if (!targets.length) return { ok: false, msg: 'Aucune cible.' };
  h.mp -= sk.cost;
  for (const t of targets) {
    if (!t) continue;
    const mx = derive(t).maxHp;
    t.hp = Math.min(mx, t.hp + amount(mx));
  }
  return { ok: true, msg: `${h.name} lance ${sk.name}.` };
}

/** Utilise un consommable hors combat. */
export function useField(s: GameState, id: ConsumableId, target?: number): FieldResult {
  const c = CONSUMABLES[id];
  if (!c.field) return { ok: false, msg: 'Inutilisable ici.' };
  if ((s.consumables[id] ?? 0) <= 0) return { ok: false, msg: `Plus de ${c.name.toLowerCase()}.` };
  const t = target !== undefined ? s.party[target] : undefined;
  switch (id) {
    case 'soin':
    case 'grandSoin':
    case 'ferveur': {
      if (!t || t.hp <= 0) return { ok: false, msg: 'Cible invalide.' };
      const d = derive(t);
      if (id === 'ferveur') t.mp = Math.min(d.maxMp, t.mp + Math.round(d.maxMp * 0.5));
      else t.hp = Math.min(d.maxHp, t.hp + (id === 'soin' ? Math.round(d.maxHp * 0.45) : d.maxHp));
      break;
    }
    case 'braise': {
      const ko = t && t.hp <= 0 ? t : s.party.find((x) => x.hp <= 0);
      if (!ko) return { ok: false, msg: 'Personne à relever.' };
      ko.hp = Math.round(derive(ko).maxHp * 0.4);
      break;
    }
    case 'huile':
      if (s.lantern.lueur >= lanternCap(s)) return { ok: false, msg: 'La lanterne est pleine.' };
      s.lantern.lueur = Math.min(lanternCap(s), s.lantern.lueur + 50);
      break;
    case 'sel':
      break;
    case 'retour':
      if (s.location.kind !== 'dungeon') return { ok: false, msg: 'Vous êtes déjà à Morne.' };
      s.location = { kind: 'town' };
      break;
    default:
      return { ok: false, msg: 'Inutilisable ici.' };
  }
  s.consumables[id] -= 1;
  return { ok: true, msg: `${c.name} utilisée.` };
}
