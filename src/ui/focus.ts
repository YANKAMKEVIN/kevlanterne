/**
 * Accessibilité clavier des fenêtres : pile des calques ouverts (seul celui du
 * dessus reçoit les touches, une seule fenêtre se ferme par Échap), focus
 * placé dans la fenêtre à l’ouverture, piégé par Tab, rendu à la fermeture.
 */

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Éléments atteignables au clavier dans `root`, dans l’ordre du document. */
export function focusables(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[hidden], [inert], [aria-hidden="true"]') && el.style.display !== 'none' && el.style.visibility !== 'hidden');
}

/** Tab / Maj+Tab bouclent à l’intérieur de `root` ; renvoie vrai si la touche est traitée. */
export function trapTab(root: Element, e: KeyboardEvent): boolean {
  if (e.key !== 'Tab') return false;
  e.preventDefault();
  const list = focusables(root);
  if (!list.length) return true;
  const i = list.indexOf(document.activeElement as HTMLElement);
  const last = list.length - 1;
  const next = e.shiftKey ? (i <= 0 ? last : i - 1) : i < 0 || i === last ? 0 : i + 1;
  list[next]?.focus();
  return true;
}

interface Layer {
  el: HTMLElement;
  key: (e: KeyboardEvent) => void;
  prev: Element | null;
}

const stack: Layer[] = [];

function onKeyDown(e: KeyboardEvent): void {
  // une fenêtre retirée du DOM sans passer par sa fermeture ne garde pas le clavier
  while (stack.length && !stack[stack.length - 1]?.el.isConnected) stack.pop();
  const top = stack[stack.length - 1];
  if (!top) return document.removeEventListener('keydown', onKeyDown, true);
  // les commandes du jeu (déplacements, raccourcis) ne passent pas sous une fenêtre ;
  // l’action native d’une touche (Espace sur un bouton…) reste possible
  e.stopPropagation();
  // la fenêtre peut traiter Tab elle-même (la carte se referme comme elle s’ouvre)
  top.key(e);
  if (!e.defaultPrevented) trapTab(top.el, e);
}

/** Fenêtre du dessus, celle qui reçoit les touches (manette : navigation limitée à elle). */
export function topLayer(): HTMLElement | null {
  for (let i = stack.length - 1; i >= 0; i--) {
    const el = stack[i]?.el;
    if (el?.isConnected) return el;
  }
  return null;
}

/** Nombre de calques ouverts (tests). */
export const layerCount = (): number => stack.filter((l) => l.el.isConnected).length;

/**
 * Ouvre un calque clavier sur `el` : il reçoit seul les touches, le focus y
 * entre (premier contrôle, la croix de fermeture en dernier recours) et
 * revient à l’élément d’origine quand on le retire. Renvoie la fonction de retrait.
 */
export function pushLayer(el: HTMLElement, key: (e: KeyboardEvent) => void): () => void {
  if (!stack.length) document.addEventListener('keydown', onKeyDown, true);
  const layer: Layer = { el, key, prev: document.activeElement };
  stack.push(layer);
  // le contenu de la fenêtre est souvent ajouté juste après l’ouverture
  queueMicrotask(() => {
    if (stack[stack.length - 1] !== layer || el.contains(document.activeElement)) return;
    const list = focusables(el);
    const first = list.find((x) => !x.classList.contains('x')) ?? list[0];
    if (first) first.focus({ preventScroll: true });
    else {
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    }
  });
  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    const i = stack.indexOf(layer);
    if (i >= 0) stack.splice(i, 1);
    if (!stack.length) document.removeEventListener('keydown', onKeyDown, true);
    const back = layer.prev as HTMLElement | null;
    if (i === stack.length && back?.isConnected && typeof back.focus === 'function') back.focus({ preventScroll: true });
  };
}

/** Dernière interaction au clavier (vrai) ou au pointeur (faux) : le combat place alors le focus. */
let keyboard = false;
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => (keyboard = true), true);
  document.addEventListener('pointerdown', () => (keyboard = false), true);
}
export const usingKeyboard = (): boolean => keyboard;

/** Rend un élément non bouton activable au clavier (Entrée, Espace) et annoncé comme bouton. */
export function pressable(el: HTMLElement, label: string, act: () => void): HTMLElement {
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.setAttribute('aria-label', label);
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    act();
  });
  return el;
}

/**
 * Reconstruit `container` (fn) sans perdre la place du clavier : le contrôle
 * qui avait le focus est retrouvé au même rang (ou le dernier, s’il a disparu).
 */
export function keepFocus(container: Element, fn: () => void): void {
  const before = focusables(container);
  const i = before.indexOf(document.activeElement as HTMLElement);
  fn();
  if (i < 0 || container.contains(document.activeElement)) return;
  const after = focusables(container);
  after[Math.min(i, after.length - 1)]?.focus({ preventScroll: true });
}
