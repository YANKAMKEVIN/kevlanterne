import type { Elem, StatusId } from '../core/types';

/** Cible d'une compétence (point de vue du lanceur). */
export type Target = 'enemy' | 'enemies' | 'frontRow' | 'ally' | 'allies' | 'self' | 'koAlly';
export type SkillKind = 'phys' | 'mag' | 'heal' | 'buff' | 'revive' | 'debuff';

export interface StatusApply {
  id: StatusId;
  chance: number;
  turns: number;
  power?: number;
}

export interface SkillDef {
  id: string;
  name: string;
  desc: string;
  cost: number;
  target: Target;
  kind: SkillKind;
  power: number;
  elem?: Elem;
  hits?: number;
  /** Utilisable depuis le rang arrière sans pénalité. */
  ranged?: boolean;
  status?: StatusApply;
  selfStatus?: StatusApply;
  /** Multiplicateur de dégâts si la cible est sous ce seuil de PV (ratio). */
  execute?: { below: number; mult: number };
  /** Part des dégâts rendue en PV au lanceur. */
  drain?: number;
  /** Bonus contre les morts-vivants / ombres. */
  holy?: number;
  /** Coût en lueur de lanterne (compétences de groupe). */
  lueur?: number;
  /** Retire les altérations négatives des cibles. */
  cleanse?: boolean;
  /** Vole de l'or (en multiple du niveau de la cible). */
  steal?: number;
}

const S = (s: SkillDef): SkillDef => s;

export const SKILLS: Record<string, SkillDef> = Object.fromEntries(
  [
    // Attaque de base (référence pour l'IA et l'interface)
    S({ id: 'attaque', name: 'Attaque', desc: 'Frappe avec l’arme équipée.', cost: 0, target: 'enemy', kind: 'phys', power: 1 }),
    // --- Lame
    S({ id: 'taille', name: 'Taille profonde', desc: 'Coup puissant qui fait saigner (poison).', cost: 4, target: 'enemy', kind: 'phys', power: 1.6, status: { id: 'poison', chance: 0.5, turns: 3, power: 0.06 } }),
    S({ id: 'balayage', name: 'Balayage', desc: 'Frappe tout le rang avant ennemi.', cost: 6, target: 'frontRow', kind: 'phys', power: 1.05 }),
    S({ id: 'briseGarde', name: 'Brise-garde', desc: 'Fend l’armure : défense réduite.', cost: 6, target: 'enemy', kind: 'phys', power: 1.2, status: { id: 'brise', chance: 0.9, turns: 3 } }),
    S({ id: 'fureur', name: 'Fureur', desc: 'Augmente fortement son attaque.', cost: 8, target: 'self', kind: 'buff', power: 0, selfStatus: { id: 'force', chance: 1, turns: 4, power: 0.5 } }),
    S({ id: 'execution', name: 'Exécution', desc: 'Dégâts triplés sous 35 % de PV.', cost: 10, target: 'enemy', kind: 'phys', power: 1.5, execute: { below: 0.35, mult: 2.2 } }),
    S({ id: 'danseAcier', name: 'Danse d’acier', desc: 'Quatre coups sur des cibles au hasard.', cost: 16, target: 'enemies', kind: 'phys', power: 0.85, hits: 4 }),
    S({ id: 'lameAube', name: 'Lame de l’aube', desc: 'Frappe sacrée sur tous les ennemis.', cost: 24, target: 'enemies', kind: 'phys', power: 1.5, elem: 'sacre' }),
    // --- Gardien
    S({ id: 'provocation', name: 'Provocation', desc: 'Attire les coups ennemis et durcit sa garde.', cost: 3, target: 'self', kind: 'buff', power: 0, selfStatus: { id: 'provoc', chance: 1, turns: 3, power: 0.25 } }),
    S({ id: 'coupBouclier', name: 'Coup de bouclier', desc: 'Peut étourdir la cible.', cost: 5, target: 'enemy', kind: 'phys', power: 1.0, status: { id: 'etourdi', chance: 0.55, turns: 1 } }),
    S({ id: 'rempart', name: 'Rempart', desc: 'Défense accrue pour toute l’équipe.', cost: 9, target: 'allies', kind: 'buff', power: 0, status: { id: 'rempart', chance: 1, turns: 3, power: 0.35 } }),
    S({ id: 'egide', name: 'Égide', desc: 'Bouclier qui absorbe les dégâts d’un allié.', cost: 8, target: 'ally', kind: 'buff', power: 2.2, status: { id: 'bouclier', chance: 1, turns: 4 } }),
    S({ id: 'marteauJuste', name: 'Marteau du juste', desc: 'Coup sacré, terrible contre les ombres.', cost: 10, target: 'enemy', kind: 'phys', power: 1.7, elem: 'sacre', holy: 1.5 }),
    S({ id: 'bastion', name: 'Bastion', desc: 'Bouclier sur toute l’équipe.', cost: 18, target: 'allies', kind: 'buff', power: 1.5, status: { id: 'bouclier', chance: 1, turns: 4 } }),
    S({ id: 'seisme', name: 'Séisme', desc: 'Ébranle le sol : dégâts et étourdissement.', cost: 22, target: 'enemies', kind: 'phys', power: 1.2, status: { id: 'etourdi', chance: 0.35, turns: 1 } }),
    // --- Rôdeuse
    S({ id: 'tirPrecis', name: 'Tir précis', desc: 'Tir qui ne manque jamais, critique fréquent.', cost: 3, target: 'enemy', kind: 'phys', power: 1.45, ranged: true }),
    S({ id: 'flecheVenin', name: 'Flèche venimeuse', desc: 'Empoisonne gravement.', cost: 5, target: 'enemy', kind: 'phys', power: 0.9, ranged: true, status: { id: 'poison', chance: 0.9, turns: 4, power: 0.09 } }),
    S({ id: 'pluieFleches', name: 'Pluie de flèches', desc: 'Touche tous les ennemis.', cost: 9, target: 'enemies', kind: 'phys', power: 0.85, ranged: true }),
    S({ id: 'pasOmbre', name: 'Pas de l’ombre', desc: 'Esquive presque tout pendant 2 tours.', cost: 7, target: 'self', kind: 'buff', power: 0, selfStatus: { id: 'esquive', chance: 1, turns: 2, power: 0.6 } }),
    S({ id: 'coupMortel', name: 'Coup mortel', desc: 'Critique garanti.', cost: 12, target: 'enemy', kind: 'phys', power: 2.0, ranged: true }),
    S({ id: 'flecheAveugle', name: 'Flèche de cendre', desc: 'Aveugle tous les ennemis.', cost: 14, target: 'enemies', kind: 'phys', power: 0.7, ranged: true, status: { id: 'aveugle', chance: 0.6, turns: 2 } }),
    S({ id: 'salveEtoiles', name: 'Salve d’étoiles', desc: 'Six flèches perçantes.', cost: 22, target: 'enemies', kind: 'phys', power: 1.0, ranged: true, hits: 6 }),
    // --- Lumen
    S({ id: 'soin', name: 'Soin', desc: 'Rend des PV à un allié.', cost: 4, target: 'ally', kind: 'heal', power: 2.2 }),
    S({ id: 'eclat', name: 'Éclat sacré', desc: 'Lumière sacrée, double contre les ombres.', cost: 4, target: 'enemy', kind: 'mag', power: 1.25, elem: 'sacre', holy: 1.0 }),
    S({ id: 'purifier', name: 'Purifier', desc: 'Soigne et retire les altérations de l’équipe.', cost: 7, target: 'allies', kind: 'heal', power: 0.6, cleanse: true }),
    S({ id: 'benediction', name: 'Bénédiction', desc: 'Attaque et régénération pour l’équipe.', cost: 10, target: 'allies', kind: 'buff', power: 0, status: { id: 'regen', chance: 1, turns: 4, power: 0.06 } }),
    S({ id: 'soinGroupe', name: 'Grâce', desc: 'Soigne toute l’équipe.', cost: 12, target: 'allies', kind: 'heal', power: 1.5 }),
    S({ id: 'releve', name: 'Relève', desc: 'Ranime un allié tombé.', cost: 16, target: 'koAlly', kind: 'revive', power: 0.5 }),
    S({ id: 'soleilInterieur', name: 'Soleil intérieur', desc: 'Déluge sacré sur tous les ennemis.', cost: 24, target: 'enemies', kind: 'mag', power: 1.7, elem: 'sacre', holy: 0.8 }),
    // --- Arcaniste
    S({ id: 'traitGivre', name: 'Trait de givre', desc: 'Ralentit la cible.', cost: 4, target: 'enemy', kind: 'mag', power: 1.45, elem: 'givre', status: { id: 'ralenti', chance: 0.6, turns: 2 } }),
    S({ id: 'bouleFeu', name: 'Boule de feu', desc: 'Brûle tous les ennemis.', cost: 8, target: 'enemies', kind: 'mag', power: 1.05, elem: 'feu', status: { id: 'brulure', chance: 0.35, turns: 3, power: 0.05 } }),
    S({ id: 'foudre', name: 'Foudre', desc: 'Éclair dévastateur sur une cible.', cost: 9, target: 'enemy', kind: 'mag', power: 2.3, elem: 'foudre' }),
    S({ id: 'voileArcane', name: 'Voile arcanique', desc: 'Bouclier magique sur toute l’équipe.', cost: 12, target: 'allies', kind: 'buff', power: 1.1, status: { id: 'bouclier', chance: 1, turns: 4 } }),
    S({ id: 'sommeil', name: 'Berceuse du vide', desc: 'Endort tous les ennemis.', cost: 10, target: 'enemies', kind: 'debuff', power: 0, status: { id: 'sommeil', chance: 0.55, turns: 2 } }),
    S({ id: 'faille', name: 'Faille', desc: 'Déchire le réel : ombre sur tous.', cost: 18, target: 'enemies', kind: 'mag', power: 1.55, elem: 'ombre' }),
    S({ id: 'meteore', name: 'Chute d’astre', desc: 'Le sort ultime : feu sur tous.', cost: 30, target: 'enemies', kind: 'mag', power: 2.4, elem: 'feu' }),
    // --- Cendreur
    S({ id: 'fioleAcide', name: 'Fiole acide', desc: 'Ronge l’armure de la cible.', cost: 3, target: 'enemy', kind: 'mag', power: 1.1, elem: 'poison', ranged: true, status: { id: 'brise', chance: 0.85, turns: 3 } }),
    S({ id: 'gazToxique', name: 'Gaz toxique', desc: 'Empoisonne tous les ennemis.', cost: 7, target: 'enemies', kind: 'mag', power: 0.6, elem: 'poison', status: { id: 'poison', chance: 0.8, turns: 4, power: 0.07 } }),
    S({ id: 'malediction', name: 'Malédiction', desc: 'Affaiblit tous les ennemis.', cost: 8, target: 'enemies', kind: 'debuff', power: 0, status: { id: 'affaibli', chance: 0.8, turns: 3 } }),
    S({ id: 'drain', name: 'Drain', desc: 'Vole la vie de la cible.', cost: 8, target: 'enemy', kind: 'mag', power: 1.6, elem: 'ombre', drain: 0.6 }),
    S({ id: 'transmutation', name: 'Transmutation', desc: 'Change la chair en or.', cost: 6, target: 'enemy', kind: 'mag', power: 1.2, steal: 3 }),
    S({ id: 'elixirGuerre', name: 'Élixir de guerre', desc: 'Force et vitesse pour l’équipe.', cost: 14, target: 'allies', kind: 'buff', power: 0, status: { id: 'force', chance: 1, turns: 3, power: 0.3 } }),
    S({ id: 'pesteNoire', name: 'Peste noire', desc: 'Poison foudroyant sur tous les ennemis.', cost: 22, target: 'enemies', kind: 'mag', power: 1.5, elem: 'poison', status: { id: 'poison', chance: 1, turns: 4, power: 0.12 } }),
    // --- Technique d'équipe : la lanterne
    S({ id: 'embrasement', name: 'Embrasement', desc: 'Brûle 25 de lueur : feu et aveuglement sur tous.', cost: 0, lueur: 25, target: 'enemies', kind: 'mag', power: 1.3, elem: 'feu', status: { id: 'aveugle', chance: 0.7, turns: 2 } }),
    // --- Capacités des monstres
    S({ id: 'm_morsure', name: 'Morsure', desc: '', cost: 0, target: 'enemy', kind: 'phys', power: 1.15, status: { id: 'poison', chance: 0.25, turns: 3, power: 0.05 } }),
    S({ id: 'm_pince', name: 'Pince broyeuse', desc: '', cost: 0, target: 'enemy', kind: 'phys', power: 1.4 }),
    S({ id: 'm_crachat', name: 'Crachat de saumure', desc: '', cost: 0, target: 'enemy', kind: 'mag', power: 1.1, elem: 'poison', ranged: true, status: { id: 'poison', chance: 0.5, turns: 3, power: 0.05 } }),
    S({ id: 'm_cri', name: 'Cri glaçant', desc: '', cost: 0, target: 'enemies', kind: 'mag', power: 0.6, elem: 'givre', status: { id: 'ralenti', chance: 0.4, turns: 2 } }),
    S({ id: 'm_toucher', name: 'Toucher spectral', desc: '', cost: 0, target: 'enemy', kind: 'mag', power: 1.2, elem: 'ombre', drain: 0.5 }),
    S({ id: 'm_lamentation', name: 'Lamentation', desc: '', cost: 0, target: 'enemies', kind: 'mag', power: 0.75, elem: 'ombre', status: { id: 'affaibli', chance: 0.35, turns: 2 } }),
    S({ id: 'm_vague', name: 'Vague noire', desc: '', cost: 0, target: 'enemies', kind: 'mag', power: 0.95, elem: 'givre' }),
    S({ id: 'm_fournaise', name: 'Fournaise', desc: '', cost: 0, target: 'enemies', kind: 'mag', power: 0.95, elem: 'feu', status: { id: 'brulure', chance: 0.4, turns: 3, power: 0.05 } }),
    S({ id: 'm_marteau', name: 'Marteau-pilon', desc: '', cost: 0, target: 'enemy', kind: 'phys', power: 1.7, status: { id: 'etourdi', chance: 0.3, turns: 1 } }),
    S({ id: 'm_etincelle', name: 'Arc électrique', desc: '', cost: 0, target: 'enemy', kind: 'mag', power: 1.35, elem: 'foudre', ranged: true }),
    S({ id: 'm_spores', name: 'Spores', desc: '', cost: 0, target: 'enemies', kind: 'mag', power: 0.5, elem: 'poison', status: { id: 'sommeil', chance: 0.25, turns: 1 } }),
    S({ id: 'm_ronces', name: 'Ronces', desc: '', cost: 0, target: 'enemies', kind: 'phys', power: 0.8, status: { id: 'poison', chance: 0.35, turns: 3, power: 0.05 } }),
    S({ id: 'm_devorer', name: 'Dévorer la lueur', desc: '', cost: 0, target: 'enemies', kind: 'mag', power: 1.1, elem: 'ombre', status: { id: 'aveugle', chance: 0.5, turns: 2 } }),
    S({ id: 'm_eclipse', name: 'Éclipse', desc: '', cost: 0, target: 'enemies', kind: 'mag', power: 1.45, elem: 'ombre' }),
    S({ id: 'm_soin', name: 'Rituel de chair', desc: '', cost: 0, target: 'ally', kind: 'heal', power: 2.0 }),
    S({ id: 'm_garde', name: 'Carapace', desc: '', cost: 0, target: 'self', kind: 'buff', power: 0, selfStatus: { id: 'rempart', chance: 1, turns: 3, power: 0.4 } }),
    S({ id: 'm_rage', name: 'Rage', desc: '', cost: 0, target: 'self', kind: 'buff', power: 0, selfStatus: { id: 'force', chance: 1, turns: 3, power: 0.4 } }),
    S({ id: 'm_charge', name: 'Charge', desc: '', cost: 0, target: 'enemy', kind: 'phys', power: 1.9 }),
    S({ id: 'm_griffes', name: 'Griffes', desc: '', cost: 0, target: 'frontRow', kind: 'phys', power: 0.9 }),
  ].map((s) => [s.id, s]),
);

export function skill(id: string): SkillDef {
  const s = SKILLS[id];
  if (!s) throw new Error(`Compétence inconnue : ${id}`);
  return s;
}
