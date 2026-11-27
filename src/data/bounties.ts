/** Primes du tableau de Morne : chaque élite vaincue rapporte une récompense. */
export interface BountyDef {
  id: string;
  title: string;
  floor: number;
  gold: number;
  shards: number;
  text: string;
}

export const BOUNTIES: BountyDef[] = [
  { id: 'saumurier2', title: 'Le Saumurier ancien', floor: 2, gold: 150, shards: 1, text: 'Un crabe géant coupe la route des sauniers. Aux Salines Blanches.' },
  { id: 'cristallins3', title: 'Les statues de sel', floor: 3, gold: 220, shards: 1, text: 'Des cristallins gardent la rive sud de la Mer Intérieure.' },
  { id: 'chevalier4', title: 'Le Chevalier englouti', floor: 4, gold: 400, shards: 1, text: 'Il garde la clé du capitaine, sur les Quais Noyés.' },
  { id: 'ossuaire5', title: 'La garde d’os', floor: 5, gold: 520, shards: 2, text: 'Les gardes cerclés de bronze de l’Ossuaire.' },
  { id: 'pretres6', title: 'Les Prêtres de la Marée', floor: 6, gold: 640, shards: 2, text: 'Ils psalmodient dans la nef du Sanctuaire.' },
  { id: 'automates7', title: 'L’atelier qui marche', floor: 7, gold: 800, shards: 2, text: 'Des automates s’agitent dans l’atelier du sud.' },
  { id: 'colosse8', title: 'Le Colosse de fonte', floor: 8, gold: 1000, shards: 2, text: 'Il a avalé la clé du pont des Hauts-Fourneaux.' },
  { id: 'jardiniers10', title: 'Les jardiniers creux', floor: 10, gold: 1300, shards: 3, text: 'Ils taillent une haie qui saigne, dans les Serres Mortes.' },
  { id: 'spores11', title: 'La Mère des Spores', floor: 11, gold: 1600, shards: 3, text: 'Quelque part dans le Labyrinthe de Ronces.' },
];
