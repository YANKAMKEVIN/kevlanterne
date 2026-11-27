import type { Dir } from '../../core/types';

/**
 * Légende des cartes (une case = un caractère) :
 *  #  mur            .  sol             ,  sol décoré (flaques, gravats)
 *  +  porte          S  mur secret      T  piège à plaque
 *  <  escalier haut  >  escalier bas    F  fontaine (soin)
 *  A  autel de lueur (sauvegarde, lanterne, point de passage)
 *  R  pivot (désoriente)                D  zone de ténèbres
 *  ~  gouffre / eau profonde / fonte (infranchissable)
 *  C  coffre (butin aléatoire)          1-9  herse (ouverte par un levier)
 *  a-z  objet décrit dans `objects`
 */
export type FloorObject =
  | { kind: 'note'; title: string; text: string }
  | { kind: 'key'; key: string; name: string }
  | { kind: 'lock'; key: string }
  | { kind: 'lever'; gate: string }
  | { kind: 'chest'; tier?: number; rarity?: 0 | 1 | 2 | 3 | 4; unique?: string; gold?: number; shards?: number }
  | { kind: 'fixed'; id: string; foes: string[]; text: string; boss?: boolean; wick?: number; unique?: string }
  | { kind: 'teleport'; to: [number, number]; text?: string }
  | { kind: 'merchant'; name: string }
  | { kind: 'npc'; name: string; text: string };

export interface FloorDef {
  id: number;
  name: string;
  zone: number;
  /** Niveaux conseillés. */
  level: [number, number];
  map: string[];
  /** Orientation à l’arrivée par l’escalier. */
  startDir: Dir;
  objects: Record<string, FloorObject>;
  /** Groupes de rencontres aléatoires et poids. */
  encounters: [string[], number][];
  rate: number;
  intro: string;
  /** Niveau imposé aux monstres (Abîme). */
  monsterLevel?: number;
}

export const ZONES = [
  { id: 1, name: 'Les Caves Salines', color: '#8fd6ff', fog: '#0b1418', ambient: '#1b3340' },
  { id: 2, name: 'La Nécropole Engloutie', color: '#5ef0c0', fog: '#06110f', ambient: '#12302a' },
  { id: 3, name: 'La Fonderie Muette', color: '#ff9a3a', fog: '#140a06', ambient: '#3a2010' },
  { id: 4, name: 'Le Jardin Sans Soleil', color: '#c58cff', fog: '#0c0812', ambient: '#28173a' },
  { id: 5, name: 'L’Abîme', color: '#ffcf6b', fog: '#050407', ambient: '#1e1a12' },
] as const;
