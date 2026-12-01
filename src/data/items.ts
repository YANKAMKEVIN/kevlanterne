import type { BonusKey, ConsumableId, Slot } from '../core/types';
import type { ArmorType, WeaponType } from './classes';

export interface BaseDef {
  id: string;
  slot: Slot;
  name: string;
  weapon?: WeaponType;
  armor?: ArmorType;
  /** Bonus de base au palier 1 et gain par palier. */
  stats: Partial<Record<BonusKey, [number, number]>>;
}

export const BASES: BaseDef[] = [
  { id: 'epee', slot: 'arme', name: 'Épée', weapon: 'epee', stats: { atk: [6, 6.5] } },
  { id: 'masse', slot: 'arme', name: 'Masse', weapon: 'masse', stats: { atk: [5, 5.6], def: [1, 1], mag: [1, 1.6] } },
  { id: 'arc', slot: 'arme', name: 'Arc', weapon: 'arc', stats: { atk: [5, 6], crit: [3, 0.6] } },
  { id: 'dague', slot: 'arme', name: 'Dague', weapon: 'dague', stats: { atk: [4, 5], crit: [5, 0.8], spd: [1, 0.6] } },
  { id: 'baton', slot: 'arme', name: 'Bâton', weapon: 'baton', stats: { atk: [2, 2], mag: [6, 6.2], fe: [4, 3] } },
  { id: 'encensoir', slot: 'arme', name: 'Encensoir', weapon: 'encensoir', stats: { atk: [2, 2.5], mag: [5, 5.6], res: [1, 1] } },
  { id: 'plates', slot: 'armure', name: 'Plates', armor: 'lourde', stats: { def: [6, 5.2], pv: [6, 6] } },
  { id: 'cuir', slot: 'armure', name: 'Cuirasse', armor: 'legere', stats: { def: [4, 3.4], spd: [1, 0.5] } },
  { id: 'robe', slot: 'armure', name: 'Robe', armor: 'tissu', stats: { def: [2, 1.8], res: [3, 2.6], fe: [3, 2.5] } },
  { id: 'heaume', slot: 'tete', name: 'Heaume', armor: 'lourde', stats: { def: [3, 2.4], pv: [3, 3] } },
  { id: 'capuche', slot: 'tete', name: 'Capuche', stats: { def: [1, 1.2], res: [1, 1.2] } },
  { id: 'diademe', slot: 'tete', name: 'Diadème', armor: 'tissu', stats: { res: [2, 2], mag: [1, 1.6] } },
  { id: 'anneau', slot: 'acc', name: 'Anneau', stats: { crit: [2, 0.4] } },
  { id: 'amulette', slot: 'acc', name: 'Amulette', stats: { res: [2, 1.6] } },
  { id: 'talisman', slot: 'acc', name: 'Talisman', stats: { pv: [5, 5] } },
];

export const BASE_BY_ID: Record<string, BaseDef> = Object.fromEntries(BASES.map((b) => [b.id, b]));

/** Matériaux par palier (1 → 8). */
export const MATERIALS = ['Fer', 'Acier gris', 'Argent-sel', 'Bronze noyé', 'Laiton ardent', 'Obsidienne', 'Lueuracier', 'Astre-noir'];
export const MAX_TIER = MATERIALS.length;

export const RARITY_NAMES = ['Commun', 'Raffiné', 'Rare', 'Épique', 'Légendaire'];
/** Signe de chaque rareté, affiché devant le nom : la couleur n’est jamais seule à la dire. */
export const RARITY_MARKS = ['', '◆', '◆◆', '◆◆◆', '★'];
export const RARITY_COLORS = ['#c9c2b4', '#7fd08a', '#6fb4ff', '#c58cff', '#ffb347'];

export interface AffixDef {
  k: BonusKey;
  label: string;
  /** Valeur au palier 1 et gain par palier. */
  base: number;
  per: number;
  prefix: string;
  suffix: string;
  slots?: Slot[];
  pct?: boolean;
}

export const AFFIXES: AffixDef[] = [
  { k: 'for', label: 'Force', base: 2, per: 1.6, prefix: 'Robuste', suffix: 'de l’Ours' },
  { k: 'agi', label: 'Agilité', base: 2, per: 1.6, prefix: 'Agile', suffix: 'du Lynx' },
  { k: 'int', label: 'Intellect', base: 2, per: 1.6, prefix: 'Savant', suffix: 'du Hibou' },
  { k: 'esp', label: 'Esprit', base: 2, per: 1.6, prefix: 'Pieux', suffix: 'de la Flamme' },
  { k: 'end', label: 'Endurance', base: 2, per: 1.6, prefix: 'Tenace', suffix: 'du Roc' },
  { k: 'pv', label: 'PV', base: 8, per: 8, prefix: 'Vigoureux', suffix: 'de Vie' },
  { k: 'fe', label: 'Ferveur', base: 4, per: 3, prefix: 'Fervent', suffix: 'de Ferveur' },
  { k: 'atk', label: 'Attaque', base: 2, per: 2.2, prefix: 'Cruel', suffix: 'du Carnage', slots: ['arme', 'acc'] },
  { k: 'mag', label: 'Magie', base: 2, per: 2.2, prefix: 'Arcanique', suffix: 'des Arcanes', slots: ['arme', 'acc', 'tete'] },
  { k: 'def', label: 'Défense', base: 2, per: 1.8, prefix: 'Renforcé', suffix: 'du Rempart', slots: ['armure', 'tete', 'acc'] },
  { k: 'res', label: 'Résistance', base: 2, per: 1.8, prefix: 'Béni', suffix: 'du Voile' },
  { k: 'spd', label: 'Vitesse', base: 1, per: 0.7, prefix: 'Vif', suffix: 'du Vent' },
  { k: 'crit', label: 'Critique %', base: 2, per: 0.6, prefix: 'Aiguisé', suffix: 'de la Faille', pct: true },
  { k: 'vol', label: 'Vol de vie %', base: 2, per: 0.5, prefix: 'Vampire', suffix: 'du Sang', slots: ['arme', 'acc'], pct: true },
  { k: 'regen', label: 'Ferveur / tour', base: 1, per: 0.35, prefix: 'Inspiré', suffix: 'de l’Aube', slots: ['acc', 'tete'] },
  { k: 'lueur', label: 'Économie de lueur %', base: 4, per: 1.5, prefix: 'Lumineux', suffix: 'de la Lanterne', slots: ['acc'], pct: true },
  { k: 'resFeu', label: 'Rés. feu %', base: 8, per: 3, prefix: 'Ignifugé', suffix: 'des Braises', pct: true },
  { k: 'resGivre', label: 'Rés. givre %', base: 8, per: 3, prefix: 'Fourré', suffix: 'du Givre', pct: true },
  { k: 'resOmbre', label: 'Rés. ombre %', base: 8, per: 3, prefix: 'Sanctifié', suffix: 'de l’Aurore', pct: true },
  { k: 'resPoison', label: 'Rés. poison %', base: 8, per: 3, prefix: 'Immunisé', suffix: 'de la Mithridate', pct: true },
];

export const AFFIX_BY_KEY: Record<string, AffixDef> = Object.fromEntries(AFFIXES.map((a) => [a.k, a]));

export interface UniqueDef {
  id: string;
  name: string;
  base: string;
  tier: number;
  affixes: [BonusKey, number][];
  lore: string;
}

/** Objets légendaires uniques, lâchés par les gardiens et dans l’Abîme. */
export const UNIQUES: UniqueDef[] = [
  { id: 'pinceSaumure', name: 'Pince de la Mère-Saumure', base: 'masse', tier: 3, affixes: [['for', 8], ['end', 8], ['resPoison', 40]], lore: 'Encore humide, elle sent la mer morte.' },
  { id: 'arcSel', name: 'Arc des Mille Cristaux', base: 'arc', tier: 3, affixes: [['agi', 9], ['crit', 10], ['spd', 3]], lore: 'Chaque flèche part avec un tintement de verre.' },
  { id: 'voileNoye', name: 'Voile du Noyé', base: 'robe', tier: 5, affixes: [['esp', 12], ['resOmbre', 40], ['regen', 3]], lore: 'Tissé par les mains de ceux qui ne sont jamais remontés.' },
  { id: 'cloche', name: 'Cloche des Profondeurs', base: 'amulette', tier: 5, affixes: [['pv', 60], ['res', 14], ['lueur', 20]], lore: 'Elle sonne seule quand la lumière faiblit.' },
  { id: 'coeurFonte', name: 'Cœur de l’Archifondeur', base: 'talisman', tier: 7, affixes: [['for', 14], ['int', 14], ['atk', 14], ['mag', 14]], lore: 'Il bat encore, lentement, à la cadence d’un marteau.' },
  { id: 'enclume', name: 'Égide-Enclume', base: 'plates', tier: 7, affixes: [['end', 18], ['def', 22], ['resFeu', 50]], lore: 'Forgée pour encaisser le poids d’une montagne.' },
  { id: 'aurore', name: 'Aurore, lame de la Première Lueur', base: 'epee', tier: 8, affixes: [['for', 20], ['crit', 15], ['vol', 8], ['resOmbre', 30]], lore: 'La lame qui a tranché la première nuit.' },
  { id: 'sceptre', name: 'Sceptre Sans-Soleil', base: 'baton', tier: 8, affixes: [['int', 22], ['fe', 40], ['regen', 5]], lore: 'Il pousse encore des racines quand on le pose.' },
  { id: 'sablier', name: 'Sablier d’Abîme', base: 'anneau', tier: 8, affixes: [['spd', 10], ['agi', 14], ['crit', 12]], lore: 'Le sable y tombe vers le haut.' },
];

export const UNIQUE_BY_ID: Record<string, UniqueDef> = Object.fromEntries(UNIQUES.map((u) => [u.id, u]));

export interface ConsumableDef {
  id: ConsumableId;
  name: string;
  desc: string;
  price: number;
  battle: boolean;
  field: boolean;
  /** Ciblage de l’objet en combat ou en exploration. */
  target: 'ally' | 'allies' | 'koAlly' | 'none' | 'enemies';
}

export const CONSUMABLES: Record<ConsumableId, ConsumableDef> = {
  soin: { id: 'soin', name: 'Fiole de soin', desc: 'Rend 45 % des PV d’un allié.', price: 30, battle: true, field: true, target: 'ally' },
  grandSoin: { id: 'grandSoin', name: 'Grande fiole', desc: 'Rend tous les PV d’un allié.', price: 140, battle: true, field: true, target: 'ally' },
  ferveur: { id: 'ferveur', name: 'Élixir de ferveur', desc: 'Rend 50 % de la Ferveur d’un allié.', price: 80, battle: true, field: true, target: 'ally' },
  huile: { id: 'huile', name: 'Huile de lanterne', desc: 'Rend 50 de lueur à la lanterne.', price: 40, battle: false, field: true, target: 'none' },
  sel: { id: 'sel', name: 'Sel purifiant', desc: 'Retire les altérations de toute l’équipe.', price: 45, battle: true, field: true, target: 'allies' },
  braise: { id: 'braise', name: 'Braise de relève', desc: 'Ranime un allié tombé avec 40 % de PV.', price: 220, battle: true, field: true, target: 'koAlly' },
  retour: { id: 'retour', name: 'Pierre de retour', desc: 'Ramène l’équipe à Morne, hors combat.', price: 120, battle: false, field: true, target: 'none' },
  bombe: { id: 'bombe', name: 'Bombe de feu grégeois', desc: 'Dégâts de feu sur tous les ennemis.', price: 90, battle: true, field: false, target: 'enemies' },
};

export const CONSUMABLE_IDS = Object.keys(CONSUMABLES) as ConsumableId[];
