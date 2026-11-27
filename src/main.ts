import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import './ui/styles.css';
import { App } from './game/app';
import { browserStore } from './game/settings';
import type { GameState } from './core/types';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const app = new App(canvas, ui, browserStore());

/** Accès de débogage et de test (parcours automatisé de bout en bout). */
declare global {
  interface Window {
    __kevlanterne?: {
      app: App;
      state: () => GameState | null;
      screen: () => string;
    };
  }
}
window.__kevlanterne = { app, state: () => app.s, screen: () => app.screen };

requestAnimationFrame(() => document.getElementById('loader')?.classList.add('done'));
