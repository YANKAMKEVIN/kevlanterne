import type { ClassId, Row, StatKey } from '../core/types';

export type WeaponType = 'epee' | 'masse' | 'arc' | 'dague' | 'baton' | 'encensoir';
export type ArmorType = 'lourde' | 'legere' | 'tissu';

export interface ClassDef {
  id: ClassId;
  name: string;
  title: string;
  desc: string;
  role: string;
  color: string;
  glyph: string;
  row: Row;
  base: Record<StatKey, number>;
  growth: Record<StatKey, number>;
  hp0: number;
  hpG: number;
  mp0: number;
  mpG: number;
  /** Statistique qui alimente la Ferveur (points de compétence). */
  mpStat: StatKey;
  weapons: WeaponType[];
  armors: ArmorType[];
  /** [niveau, compétence] dans l'ordre d'apprentissage. */
  skills: [number, string][];
  names: string[];
}

export const CLASSES: Record<ClassId, ClassDef> = {
  lame: {
    id: 'lame',
    name: 'Lame',
    title: 'Lame de la Compagnie',
    desc: 'Combattante d’avant-garde : dégâts physiques lourds, achève les blessés.',
    role: 'Dégâts au contact',
    color: '#e8734a',
    glyph: 'M12 2 L14 14 L12 22 L10 14 Z M7 15 H17 V17 H7 Z',
    row: 'front',
    base: { for: 12, agi: 8, int: 3, esp: 4, end: 9 },
    growth: { for: 2.4, agi: 1.2, int: 0.3, esp: 0.5, end: 1.6 },
    hp0: 46,
    hpG: 11,
    mp0: 14,
    mpG: 2.4,
    mpStat: 'end',
    weapons: ['epee', 'masse', 'dague'],
    armors: ['lourde', 'legere'],
    skills: [
      [1, 'taille'],
      [3, 'balayage'],
      [6, 'briseGarde'],
      [10, 'fureur'],
      [14, 'execution'],
      [19, 'danseAcier'],
      [25, 'lameAube'],
    ],
    names: ['Isaure', 'Brannoc', 'Sélène', 'Ardan'],
  },
  gardien: {
    id: 'gardien',
    name: 'Gardien',
    title: 'Gardien du Seuil',
    desc: 'Mur vivant : attire les coups, protège l’équipe de boucliers.',
    role: 'Protection',
    color: '#c9a45c',
    glyph: 'M12 2 L20 5 V12 C20 17 16 20 12 22 C8 20 4 17 4 12 V5 Z',
    row: 'front',
    base: { for: 10, agi: 5, int: 3, esp: 7, end: 13 },
    growth: { for: 1.8, agi: 0.8, int: 0.3, esp: 1.0, end: 2.4 },
    hp0: 58,
    hpG: 14,
    mp0: 12,
    mpG: 2.2,
    mpStat: 'esp',
    weapons: ['epee', 'masse'],
    armors: ['lourde'],
    skills: [
      [1, 'provocation'],
      [2, 'coupBouclier'],
      [5, 'rempart'],
      [9, 'egide'],
      [13, 'marteauJuste'],
      [18, 'bastion'],
      [24, 'seisme'],
    ],
    names: ['Corvin', 'Hildre', 'Maëlor', 'Ysolde'],
  },
  rodeuse: {
    id: 'rodeuse',
    name: 'Rôdeuse',
    title: 'Rôdeuse des Gouffres',
    desc: 'Archère furtive : tirs critiques, poisons, repère pièges et passages secrets.',
    role: 'Tir & éclaireur',
    color: '#7fc77a',
    glyph: 'M4 20 L20 4 M15 4 H20 V9 M4 20 L8 19 L5 16 Z',
    row: 'back',
    base: { for: 8, agi: 13, int: 5, esp: 5, end: 7 },
    growth: { for: 1.5, agi: 2.4, int: 0.6, esp: 0.6, end: 1.1 },
    hp0: 38,
    hpG: 9,
    mp0: 16,
    mpG: 2.6,
    mpStat: 'agi',
    weapons: ['arc', 'dague'],
    armors: ['legere'],
    skills: [
      [1, 'tirPrecis'],
      [3, 'flecheVenin'],
      [6, 'pluieFleches'],
      [10, 'pasOmbre'],
      [14, 'coupMortel'],
      [19, 'flecheAveugle'],
      [25, 'salveEtoiles'],
    ],
    names: ['Nella', 'Vasko', 'Ilwen', 'Tamsin'],
  },
  lumen: {
    id: 'lumen',
    name: 'Lumen',
    title: 'Lumen de la Flamme',
    desc: 'Prêtresse de la Lanterne : soigne, purifie, ranime et brûle les ombres.',
    role: 'Soins',
    color: '#f2d27a',
    glyph: 'M12 2 C15 7 17 9 17 13 A5 5 0 0 1 7 13 C7 9 9 7 12 2 Z',
    row: 'back',
    base: { for: 6, agi: 7, int: 7, esp: 13, end: 8 },
    growth: { for: 0.8, agi: 1.0, int: 1.1, esp: 2.4, end: 1.2 },
    hp0: 36,
    hpG: 9,
    mp0: 22,
    mpG: 4.0,
    mpStat: 'esp',
    weapons: ['masse', 'baton'],
    armors: ['tissu', 'legere'],
    skills: [
      [1, 'soin'],
      [2, 'eclat'],
      [5, 'purifier'],
      [8, 'benediction'],
      [12, 'soinGroupe'],
      [16, 'releve'],
      [24, 'soleilInterieur'],
    ],
    names: ['Aube', 'Orsolya', 'Ferrand', 'Liesse'],
  },
  arcaniste: {
    id: 'arcaniste',
    name: 'Arcaniste',
    title: 'Arcaniste du Cercle Gris',
    desc: 'Mage élémentaire : feu, givre et foudre ravagent des groupes entiers.',
    role: 'Magie de zone',
    color: '#8fb6ff',
    glyph: 'M12 2 L15 9 L22 12 L15 15 L12 22 L9 15 L2 12 L9 9 Z',
    row: 'back',
    base: { for: 4, agi: 8, int: 14, esp: 8, end: 6 },
    growth: { for: 0.4, agi: 1.1, int: 2.6, esp: 1.3, end: 0.9 },
    hp0: 32,
    hpG: 8,
    mp0: 24,
    mpG: 4.4,
    mpStat: 'int',
    weapons: ['baton', 'dague'],
    armors: ['tissu'],
    skills: [
      [1, 'traitGivre'],
      [3, 'bouleFeu'],
      [6, 'foudre'],
      [10, 'voileArcane'],
      [13, 'sommeil'],
      [18, 'faille'],
      [26, 'meteore'],
    ],
    names: ['Quillon', 'Esmée', 'Darius', 'Ombeline'],
  },
  cendreur: {
    id: 'cendreur',
    name: 'Cendreur',
    title: 'Cendreur de la Guilde Noire',
    desc: 'Alchimiste maudit : acides, poisons, malédictions et drains de vie.',
    role: 'Altérations',
    color: '#c07ae8',
    glyph: 'M9 2 H15 V8 L20 19 A2 2 0 0 1 18 22 H6 A2 2 0 0 1 4 19 L9 8 Z',
    row: 'back',
    base: { for: 6, agi: 9, int: 11, esp: 7, end: 8 },
    growth: { for: 0.8, agi: 1.4, int: 2.1, esp: 1.0, end: 1.2 },
    hp0: 36,
    hpG: 9,
    mp0: 20,
    mpG: 3.6,
    mpStat: 'int',
    weapons: ['encensoir', 'dague'],
    armors: ['tissu', 'legere'],
    skills: [
      [1, 'fioleAcide'],
      [3, 'gazToxique'],
      [6, 'drain'],
      [9, 'malediction'],
      [12, 'transmutation'],
      [17, 'elixirGuerre'],
      [24, 'pesteNoire'],
    ],
    names: ['Morgause', 'Fennick', 'Clothilde', 'Rask'],
  },
};

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];
export const DEFAULT_PARTY: ClassId[] = ['lame', 'gardien', 'lumen', 'arcaniste'];
export const MAX_LEVEL = 50;

/** Compagnie proposée par défaut (création et départ rapide) : classes et prénoms. */
export function defaultPicks(): { cls: ClassId; name: string }[] {
  return DEFAULT_PARTY.map((cls, i) => ({ cls, name: CLASSES[cls].names[i % CLASSES[cls].names.length] ?? CLASSES[cls].name }));
}
