/** Bouton retour d'Android : ce qu'il fait selon l'écran (logique pure, testée). */
export type ActionRetour = 'quitter' | 'echap' | 'titre';

export interface EtatRetour {
  /** Écran courant : 'title', 'create', 'town', 'dungeon', 'battle'. */
  ecran: string;
  /** Une fenêtre ou un récit est ouvert par-dessus l'écran. */
  couche: boolean;
}

/**
 * Une fenêtre ouverte se referme (un récit passe à sa fin), comme avec Échap. Écran titre :
 * l'appli se ferme. Création de l'équipe : retour au titre. En ville, au donjon ou en combat,
 * le retour fait ce que fait Échap : le menu de pause, ou l'annulation de l'ordre en cours.
 */
export function actionRetour(e: EtatRetour): ActionRetour {
  if (e.couche) return 'echap';
  if (e.ecran === 'title') return 'quitter';
  if (e.ecran === 'create') return 'titre';
  return 'echap';
}
