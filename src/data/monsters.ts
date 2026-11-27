import type { Elem, Row } from '../core/types';

export type Arch = 'beast' | 'crawler' | 'blob' | 'winged' | 'humanoid' | 'wraith' | 'golem' | 'eye' | 'fungus' | 'plant' | 'serpent';

export interface MonsterDef {
  id: string;
  name: string;
  zone: number;
  level: number;
  arch: Arch;
  /** Couleurs : corps, accent, yeux/lueur. */
  pal: [string, string, string];
  mul: { hp: number; atk: number; def: number; mag: number; res: number; spd: number };
  skills: [string, number][];
  weak: Elem[];
  resist: Elem[];
  undead?: boolean;
  row: Row;
  elite?: boolean;
  boss?: boolean;
  /** Échelle du sprite (1 = normale). */
  size: number;
  desc: string;
}

const M = (m: MonsterDef): MonsterDef => m;
const mul = (hp: number, atk: number, def: number, mag: number, res: number, spd: number) => ({ hp, atk, def, mag, res, spd });

export const MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  [
    // ---------------- Zone 1 : les Caves Salines
    M({ id: 'rat', name: 'Rat de saumure', zone: 1, level: 1, arch: 'beast', pal: ['#5b4a52', '#cfd8e0', '#ff5a3c'], mul: mul(0.8, 0.9, 0.7, 0.3, 0.6, 1.3), skills: [['attaque', 3], ['m_morsure', 2]], weak: ['feu'], resist: [], row: 'front', size: 0.7, desc: 'Le sel a blanchi sa fourrure et rougi ses yeux.' }),
    M({ id: 'crabe', name: 'Crabe-lanterne', zone: 1, level: 2, arch: 'crawler', pal: ['#3f5f73', '#9fe3ff', '#bdf6ff'], mul: mul(1.0, 1.0, 1.6, 0.3, 0.8, 0.7), skills: [['attaque', 2], ['m_pince', 2], ['m_garde', 1]], weak: ['foudre'], resist: ['givre'], row: 'front', size: 0.85, desc: 'Il porte une colonie de cristaux luisants sur sa carapace.' }),
    M({ id: 'larve', name: 'Larve de sel', zone: 1, level: 2, arch: 'blob', pal: ['#d9d2c3', '#a3c9d6', '#2b3940'], mul: mul(1.2, 0.8, 0.8, 0.9, 1.0, 0.6), skills: [['attaque', 2], ['m_crachat', 3]], weak: ['feu'], resist: ['poison'], row: 'back', size: 0.8, desc: 'Une masse translucide qui digère la pierre.' }),
    M({ id: 'chiroptere', name: 'Chiroptère pâle', zone: 1, level: 3, arch: 'winged', pal: ['#4a4560', '#b8b0d8', '#ff8f6b'], mul: mul(0.8, 1.0, 0.6, 0.6, 0.7, 1.6), skills: [['attaque', 3], ['m_cri', 1]], weak: ['foudre'], resist: [], row: 'back', size: 0.8, desc: 'Ses cris figent le sang dans les veines.' }),
    M({ id: 'mineur', name: 'Mineur sans visage', zone: 1, level: 4, arch: 'humanoid', pal: ['#59514a', '#c9b48a', '#7ff0ff'], mul: mul(1.2, 1.2, 1.1, 0.4, 0.8, 0.9), skills: [['attaque', 3], ['m_charge', 1]], weak: ['sacre'], resist: [], undead: true, row: 'front', size: 1.0, desc: 'Il creuse toujours, mille ans après l’éboulement.' }),
    M({ id: 'cristallin', name: 'Cristallin', zone: 1, level: 5, arch: 'golem', pal: ['#6f93a8', '#e8fbff', '#9ff3ff'], mul: mul(1.4, 1.1, 1.8, 0.8, 1.2, 0.5), skills: [['attaque', 2], ['m_cri', 1], ['m_garde', 1]], weak: ['foudre', 'phys'], resist: ['givre', 'poison'], row: 'front', size: 1.05, desc: 'Une veine de sel qui a appris à marcher.' }),
    M({ id: 'saumurier', name: 'Saumurier ancien', zone: 1, level: 6, arch: 'crawler', pal: ['#2f4a5c', '#ffd2a0', '#ffe6a0'], mul: mul(3.2, 1.3, 1.6, 0.8, 1.0, 0.8), skills: [['m_pince', 3], ['m_crachat', 2], ['m_garde', 1]], weak: ['foudre'], resist: ['givre'], row: 'front', elite: true, size: 1.2, desc: 'Le plus vieux des crabes-lanternes. Sa carapace a la taille d’une barque.' }),
    M({ id: 'mereSaumure', name: 'La Mère-Saumure', zone: 1, level: 8, arch: 'blob', pal: ['#3d6b78', '#f3efe0', '#ffef9a'], mul: mul(9, 1.3, 1.2, 1.3, 1.2, 0.9), skills: [['m_crachat', 3], ['m_vague', 2], ['m_soin', 1], ['m_pince', 2]], weak: ['feu', 'foudre'], resist: ['givre', 'poison'], row: 'front', boss: true, size: 1.6, desc: 'Gardienne de la Première Mèche, elle a bu la mer intérieure.' }),
    // ---------------- Zone 2 : la Nécropole Engloutie
    M({ id: 'noye', name: 'Noyé', zone: 2, level: 8, arch: 'humanoid', pal: ['#3d5751', '#9cc7b4', '#c6ffde'], mul: mul(1.2, 1.1, 0.9, 0.6, 0.9, 0.7), skills: [['attaque', 3], ['m_morsure', 1]], weak: ['sacre', 'feu'], resist: ['givre'], undead: true, row: 'front', size: 1.0, desc: 'Ses poumons sont pleins d’eau noire. Il ne s’en plaint plus.' }),
    M({ id: 'feuFollet', name: 'Feu follet', zone: 2, level: 9, arch: 'eye', pal: ['#244a46', '#7dffc8', '#e9fff4'], mul: mul(0.7, 0.4, 0.6, 1.3, 1.4, 1.6), skills: [['m_toucher', 2], ['m_vague', 1]], weak: ['givre'], resist: ['ombre', 'feu'], row: 'back', size: 0.7, desc: 'Il guide les égarés vers les puits les plus profonds.' }),
    M({ id: 'anguille', name: 'Murène des cryptes', zone: 2, level: 10, arch: 'serpent', pal: ['#1f3b46', '#d7c28a', '#ff6b6b'], mul: mul(1.1, 1.4, 0.8, 0.5, 0.7, 1.3), skills: [['attaque', 2], ['m_morsure', 2], ['m_etincelle', 1]], weak: ['foudre'], resist: ['givre'], row: 'front', size: 1.0, desc: 'Elle nage entre les cercueils engloutis.' }),
    M({ id: 'spectre', name: 'Spectre de cendre', zone: 2, level: 11, arch: 'wraith', pal: ['#2c2f3b', '#b7c6d6', '#86e0ff'], mul: mul(1.0, 0.6, 0.7, 1.4, 1.3, 1.1), skills: [['m_toucher', 3], ['m_lamentation', 2]], weak: ['sacre'], resist: ['phys', 'poison'], undead: true, row: 'back', size: 1.05, desc: 'Un nom oublié qui refuse de s’éteindre.' }),
    M({ id: 'ossuaire', name: 'Garde d’ossuaire', zone: 2, level: 12, arch: 'humanoid', pal: ['#cfc6ad', '#7c6a4f', '#ff7b47'], mul: mul(1.3, 1.3, 1.5, 0.3, 0.7, 0.9), skills: [['attaque', 3], ['m_charge', 1], ['m_garde', 1]], weak: ['sacre', 'phys'], resist: ['poison', 'ombre'], undead: true, row: 'front', size: 1.05, desc: 'Ses os ont été cerclés de bronze par des prêtres sans visage.' }),
    M({ id: 'pretreNoye', name: 'Prêtre de la Marée', zone: 2, level: 13, arch: 'humanoid', pal: ['#28414a', '#5ee0c4', '#b6fff0'], mul: mul(1.1, 0.6, 0.9, 1.5, 1.4, 1.0), skills: [['m_vague', 2], ['m_soin', 2], ['m_lamentation', 1]], weak: ['feu', 'sacre'], resist: ['givre', 'ombre'], undead: true, row: 'back', size: 1.0, desc: 'Il chante pour que la marée ne redescende jamais.' }),
    M({ id: 'chevalierNoye', name: 'Chevalier englouti', zone: 2, level: 13, arch: 'humanoid', pal: ['#30474d', '#c7a35a', '#9effd8'], mul: mul(3.4, 1.5, 1.6, 0.8, 1.2, 0.9), skills: [['attaque', 2], ['m_charge', 2], ['m_vague', 1], ['m_garde', 1]], weak: ['sacre', 'foudre'], resist: ['givre', 'poison'], undead: true, row: 'front', elite: true, size: 1.3, desc: 'Il garde un pont qui n’existe plus.' }),
    M({ id: 'gardienNoyes', name: 'Le Gardien des Noyés', zone: 2, level: 15, arch: 'wraith', pal: ['#173238', '#7ff7d4', '#e6fffa'], mul: mul(9.5, 1.2, 1.2, 1.5, 1.4, 1.0), skills: [['m_vague', 3], ['m_lamentation', 2], ['m_toucher', 2], ['m_soin', 1]], weak: ['sacre', 'feu'], resist: ['givre', 'ombre', 'poison'], undead: true, row: 'front', boss: true, size: 1.7, desc: 'Gardien de la Deuxième Mèche, il compte les âmes qui coulent.' }),
    // ---------------- Zone 3 : la Fonderie Muette
    M({ id: 'automate', name: 'Automate muet', zone: 3, level: 15, arch: 'golem', pal: ['#5a4632', '#d9a85b', '#ffb347'], mul: mul(1.3, 1.3, 1.7, 0.4, 0.8, 0.7), skills: [['attaque', 3], ['m_marteau', 1]], weak: ['foudre', 'givre'], resist: ['poison', 'feu'], row: 'front', size: 1.05, desc: 'Sa bouche a été soudée. Il travaille sans fin.' }),
    M({ id: 'salamandre', name: 'Salamandre de fonte', zone: 3, level: 16, arch: 'beast', pal: ['#3a1d14', '#ff7a2f', '#fff1a8'], mul: mul(1.1, 1.3, 1.0, 1.0, 1.0, 1.3), skills: [['attaque', 2], ['m_fournaise', 2], ['m_morsure', 1]], weak: ['givre'], resist: ['feu'], row: 'front', size: 0.95, desc: 'Elle se baigne dans le métal en fusion.' }),
    M({ id: 'scorie', name: 'Scorie vivante', zone: 3, level: 17, arch: 'blob', pal: ['#2b2422', '#ff5e2a', '#ffd27a'], mul: mul(1.5, 1.0, 1.3, 1.1, 1.0, 0.6), skills: [['attaque', 2], ['m_fournaise', 2]], weak: ['givre'], resist: ['feu', 'phys'], row: 'front', size: 0.9, desc: 'Les déchets de la forge, animés par la rancune.' }),
    M({ id: 'fondeur', name: 'Fondeur masqué', zone: 3, level: 18, arch: 'humanoid', pal: ['#2e2a2a', '#b88a4a', '#ff9f3a'], mul: mul(1.1, 1.0, 1.0, 1.4, 1.2, 1.1), skills: [['m_fournaise', 2], ['m_etincelle', 2], ['m_soin', 1]], weak: ['givre', 'sacre'], resist: ['feu'], row: 'back', size: 1.0, desc: 'L’Ordre Muet a juré le silence. Ses sorts parlent pour lui.' }),
    M({ id: 'sentinelle', name: 'Sentinelle-œil', zone: 3, level: 19, arch: 'eye', pal: ['#3b3328', '#e2b25e', '#ff4a2a'], mul: mul(1.0, 0.6, 1.4, 1.5, 1.2, 1.2), skills: [['m_etincelle', 3], ['m_cri', 1]], weak: ['foudre'], resist: ['poison'], row: 'back', size: 0.85, desc: 'Une lentille de laiton qui ne cligne jamais.' }),
    M({ id: 'tisseuse', name: 'Tisseuse de laiton', zone: 3, level: 20, arch: 'crawler', pal: ['#41331f', '#e8c070', '#7af0ff'], mul: mul(1.2, 1.4, 1.3, 0.8, 1.0, 1.4), skills: [['attaque', 2], ['m_morsure', 2], ['m_etincelle', 1]], weak: ['foudre', 'givre'], resist: ['poison'], row: 'front', size: 1.0, desc: 'Une araignée d’engrenages qui tisse du fil de cuivre.' }),
    M({ id: 'colosse', name: 'Colosse de fonte', zone: 3, level: 20, arch: 'golem', pal: ['#3a2a20', '#ff8a3a', '#fff0a0'], mul: mul(3.8, 1.6, 1.8, 0.8, 1.1, 0.6), skills: [['m_marteau', 3], ['m_fournaise', 1], ['m_garde', 1]], weak: ['givre', 'foudre'], resist: ['feu', 'poison'], row: 'front', elite: true, size: 1.35, desc: 'Coulé d’une seule pièce, il n’a jamais été terminé.' }),
    M({ id: 'archifondeur', name: 'L’Archifondeur', zone: 3, level: 22, arch: 'golem', pal: ['#2a1d16', '#ffb04a', '#ffffff'], mul: mul(9, 1.35, 1.5, 1.35, 1.3, 0.9), skills: [['m_marteau', 3], ['m_fournaise', 2], ['m_etincelle', 2], ['m_rage', 1]], weak: ['givre'], resist: ['feu', 'poison', 'phys'], row: 'front', boss: true, size: 1.75, desc: 'Gardien de la Troisième Mèche, il a forgé son propre cœur.' }),
    // ---------------- Zone 4 : le Jardin Sans Soleil
    M({ id: 'vesse', name: 'Vesse-de-nuit', zone: 4, level: 22, arch: 'fungus', pal: ['#2c1f3a', '#c58cff', '#e8ffb0'], mul: mul(1.2, 0.8, 1.0, 1.2, 1.2, 0.8), skills: [['attaque', 1], ['m_spores', 3]], weak: ['feu'], resist: ['poison', 'ombre'], row: 'back', size: 0.9, desc: 'Un champignon qui respire. Et qui rêve.' }),
    M({ id: 'ronce', name: 'Ronce-mâchoire', zone: 4, level: 23, arch: 'plant', pal: ['#1f2b1d', '#9be06b', '#ff5a8a'], mul: mul(1.3, 1.4, 1.1, 0.7, 0.9, 1.0), skills: [['attaque', 2], ['m_ronces', 2], ['m_morsure', 1]], weak: ['feu'], resist: ['poison', 'givre'], row: 'front', size: 1.05, desc: 'Ses épines sont des dents. Ses racines, des doigts.' }),
    M({ id: 'phalene', name: 'Phalène d’éclipse', zone: 4, level: 24, arch: 'winged', pal: ['#211a2e', '#d9c3ff', '#7affe0'], mul: mul(1.0, 0.9, 0.8, 1.4, 1.2, 1.6), skills: [['m_devorer', 2], ['m_spores', 1], ['attaque', 1]], weak: ['foudre', 'feu'], resist: ['ombre'], row: 'back', size: 0.95, desc: 'Elle se nourrit de lumière. Votre lanterne l’attire.' }),
    M({ id: 'jardinier', name: 'Jardinier creux', zone: 4, level: 25, arch: 'humanoid', pal: ['#2a2420', '#8fd16a', '#ffe08a'], mul: mul(1.4, 1.4, 1.2, 0.8, 1.0, 0.9), skills: [['attaque', 2], ['m_charge', 1], ['m_ronces', 1]], weak: ['feu', 'sacre'], resist: ['poison'], undead: true, row: 'front', size: 1.05, desc: 'Des racines poussent par ses orbites. Il taille encore les haies.' }),
    M({ id: 'oeilPale', name: 'Œil pâle', zone: 4, level: 26, arch: 'eye', pal: ['#1c1726', '#f4e8ff', '#b77aff'], mul: mul(1.1, 0.5, 1.1, 1.7, 1.5, 1.2), skills: [['m_eclipse', 2], ['m_devorer', 1], ['m_toucher', 1]], weak: ['sacre'], resist: ['ombre'], row: 'back', size: 0.9, desc: 'Il a vu le dernier soleil se coucher.' }),
    M({ id: 'lierreSpectre', name: 'Lierre spectral', zone: 4, level: 27, arch: 'wraith', pal: ['#18221a', '#a6ffb0', '#d6ffda'], mul: mul(1.2, 0.8, 0.9, 1.6, 1.4, 1.1), skills: [['m_toucher', 2], ['m_ronces', 1], ['m_lamentation', 2]], weak: ['sacre', 'feu'], resist: ['phys', 'poison'], undead: true, row: 'back', size: 1.05, desc: 'Les âmes du jardin, enroulées autour des colonnes.' }),
    M({ id: 'mereSpores', name: 'Mère des Spores', zone: 4, level: 27, arch: 'fungus', pal: ['#26162e', '#ff9ad6', '#fff2b0'], mul: mul(4.2, 1.2, 1.3, 1.5, 1.3, 0.8), skills: [['m_spores', 2], ['m_soin', 1], ['m_eclipse', 1], ['m_ronces', 2]], weak: ['feu'], resist: ['poison', 'ombre'], row: 'front', elite: true, size: 1.4, desc: 'Le jardin tout entier est son corps.' }),
    M({ id: 'devoreur', name: 'Le Dévoreur de Lueur', zone: 4, level: 29, arch: 'wraith', pal: ['#07060c', '#ffcf6b', '#ffffff'], mul: mul(9.5, 1.35, 1.4, 1.45, 1.5, 1.1), skills: [['m_eclipse', 3], ['m_devorer', 3], ['m_toucher', 2], ['m_charge', 2], ['m_rage', 1]], weak: ['sacre'], resist: ['ombre', 'poison', 'givre'], row: 'front', boss: true, size: 1.9, desc: 'Il a avalé le soleil de Morne. Il a encore faim.' }),
  ].map((m) => [m.id, m]),
);

export function monster(id: string): MonsterDef {
  const m = MONSTERS[id];
  if (!m) throw new Error(`Monstre inconnu : ${id}`);
  return m;
}

export const ZONE_MONSTERS = (zone: number): MonsterDef[] => Object.values(MONSTERS).filter((m) => m.zone === zone && !m.boss && !m.elite);
