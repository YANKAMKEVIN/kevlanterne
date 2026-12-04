import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import './ui/styles.css';
import './ui/grille.css';
// habillage « gravure noire et une seule flamme » : après la structure, pour la recouvrir
import './ui/theme/police.css';
import './ui/theme/gravure.css';
import './ui/theme/boutons.css';
import './ui/theme/titre.css';
import './ui/theme/puits.css';
import './ui/theme/morne.css';
import './ui/theme/halo.css';
import { App } from './game/app';
import { browserStore } from './game/settings';
import type { GameState } from './core/types';
import { descendTo } from './core/explore';
import { audio } from './audio/audio';
import { initNatif } from './native/natif';
import { Halo } from './ui/halo';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const app = new App(canvas, ui, browserStore());
// le halo de la lanterne, posé sur la flamme de chaque écran
new Halo();

/** Accès de débogage et de test (parcours automatisé de bout en bout). */
declare global {
  interface Window {
    __kevlanterne?: {
      app: App;
      state: () => GameState | null;
      screen: () => string;
      warp: (floor: number) => void;
    };
    /** Posé par les tests avant le chargement : pas de baisse de qualité automatique. */
    __kevlanterneFixedQuality?: boolean;
  }
}
window.__kevlanterne = {
  app,
  state: () => app.s,
  screen: () => app.screen,
  /** Saute à l’entrée d’un étage (tests de mémoire et de rendu). */
  warp: (floor) => {
    if (!app.s) return;
    descendTo(app.s, { floor, x: -1, y: -1 });
    app.enterDungeon();
  },
};

/** Une fenêtre (pas l’écran de création, posé lui aussi sur un voile) ou un récit recouvre l’écran. */
const couche = (): boolean => !!ui.querySelector('.overlay [role=dialog], .story');

// Appli Android : bouton retour et mise en arrière-plan (sans effet dans le navigateur).
initNatif({
  etatRetour: () => ({ ecran: app.screen, couche: couche() }),
  retour: (a) => {
    if (a === 'titre') return app.showTitle();
    // même effet qu’Échap : referme la fenêtre du dessus, ouvre la pause ou annule l’ordre en combat
    const cible = document.activeElement instanceof HTMLElement ? document.activeElement : document.body;
    cible.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  },
  veille: (on) => {
    audio.sleep(on);
    if (!on) return;
    app.autosave();
    // la WebView n’envoie pas toujours visibilitychange : la partie attend en pause au retour
    if ((app.screen === 'dungeon' || app.screen === 'town') && !couche()) app.action('menu');
  },
});

requestAnimationFrame(() => document.getElementById('loader')?.classList.add('done'));
