/** Petites aides DOM, sans framework : création d’éléments, icônes, effets. */
import { pushLayer } from './focus';

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | EventListener | undefined | null>;

/** Crée un élément : h('div.panel.ornate', { onclick }, enfants…). */
export function h<K extends keyof HTMLElementTagNameMap>(sel: K | `${K}.${string}` | `${K}#${string}`, attrs: Attrs = {}, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const [tagAndId, ...classes] = sel.split('.');
  const [tag, id] = (tagAndId ?? 'div').split('#');
  const el = document.createElement(tag as K);
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'string') el.setAttribute('style', v);
    else if (k === 'class') el.className += ` ${String(v)}`;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  append(el, kids);
  return el;
}

export function append(el: Element, kids: (Child | Child[])[]): void {
  for (const k of kids.flat()) {
    if (k === null || k === undefined || k === false) continue;
    el.append(typeof k === 'object' ? k : document.createTextNode(String(k)));
  }
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Icône SVG au trait (viewBox 24). */
export function icon(path: string, cls = ''): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  if (cls) svg.setAttribute('class', cls);
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', path);
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.append(p);
  return svg;
}

export const ICONS = {
  map: 'M3 6 L9 3 L15 6 L21 3 V18 L15 21 L9 18 L3 21 Z M9 3 V18 M15 6 V21',
  party: 'M8 11 A3 3 0 1 0 8 5 A3 3 0 1 0 8 11 M2 20 C2 15 14 15 14 20 M16 11 A3 3 0 1 0 16 5 M17 15 C20 15 22 17 22 20',
  menu: 'M4 7 H20 M4 12 H20 M4 17 H20',
  oil: 'M12 3 C12 3 6 10 6 14 A6 6 0 0 0 18 14 C18 10 12 3 12 3 Z M10 15 A2 2 0 0 0 12 17',
  heal: 'M12 20 C4 14 3 9 6 6 C8.5 3.5 11 5 12 7 C13 5 15.5 3.5 18 6 C21 9 20 14 12 20 Z',
  eye: 'M2 12 C5 6 19 6 22 12 C19 18 5 18 2 12 Z M12 15 A3 3 0 1 0 12 9 A3 3 0 1 0 12 15',
  inn: 'M3 20 V9 L12 3 L21 9 V20 M3 14 H21 M7 14 V11 H11 V14',
  forge: 'M4 10 H16 L20 7 V10 L16 13 H13 V17 H17 V20 H7 V17 H11 V13 H8 C6 13 4 12 4 10 Z',
  shop: 'M4 8 H20 L19 20 H5 Z M8 8 V6 A4 4 0 0 1 16 6 V8',
  temple: 'M12 2 V6 M10 4 H14 M5 21 V11 L12 6 L19 11 V21 M9 21 V15 A3 3 0 0 1 15 15 V21',
  lantern: 'M9 3 H15 M10 3 V5 M14 3 V5 M7 5 H17 L16 19 H8 Z M12 9 C12 9 10 11.5 10 13 A2 2 0 0 0 14 13 C14 11.5 12 9 12 9 M6 21 H18',
  board: 'M4 4 H20 V16 H4 Z M8 20 L10 16 M16 20 L14 16 M7 8 H13 M7 11 H17',
  lift: 'M6 2 V22 M18 2 V22 M6 6 H18 M9 10 H15 V16 H9 Z M12 16 V22',
  save: 'M5 3 H17 L21 7 V21 H3 V3 Z M7 3 V9 H15 V3 M7 21 V14 H17 V21',
  sword: 'M14 4 L20 4 L20 10 L9 21 L3 21 L3 15 Z M6 15 L9 18',
  shield: 'M12 3 L20 6 V12 C20 17 16 20 12 21 C8 20 4 17 4 12 V6 Z',
  bag: 'M6 8 H18 L20 21 H4 Z M9 8 V6 A3 3 0 0 1 15 6 V8',
  flee: 'M14 4 A2 2 0 1 0 14 8 M10 21 L13 15 L16 17 V21 M13 15 L12 10 L7 12 M12 10 L17 13 L20 11',
  auto: 'M12 3 L13.5 9 L20 9 L15 13 L17 20 L12 16 L7 20 L9 13 L4 9 L10.5 9 Z',
  back: 'M15 5 L8 12 L15 19',
  close: 'M6 6 L18 18 M18 6 L6 18',
} as const;

/** Bulle de texte éphémère en haut de l’écran. */
export function toast(root: HTMLElement, text: string, ms = 2200): void {
  const el = h('div.toast.panel', {}, text);
  root.append(el);
  setTimeout(() => {
    el.style.transition = 'opacity 0.4s';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 450);
  }, ms);
}

/** Grande annonce centrée (« Embuscade ! », « Victoire »). */
export function banner(root: HTMLElement, text: string): void {
  const el = h('div.banner', {}, text);
  root.append(el);
  setTimeout(() => el.remove(), 2300);
}

/** Chiffre flottant (dégâts, soins) à une position écran. */
export function floatText(root: HTMLElement, x: number, y: number, text: string, kind = ''): void {
  const el = h('div.float', { style: `left:${Math.round(x)}px;top:${Math.round(y)}px` }, text);
  if (kind) el.classList.add(kind);
  root.append(el);
  setTimeout(() => el.remove(), 1050);
}

let dialogSeq = 0;

export interface ModalOpts {
  onClose?: () => void;
  wide?: boolean;
  cls?: string;
  /** Touches propres à la fenêtre (Entrée pour valider…), actives tant qu’elle est au premier plan. */
  onKey?: (e: KeyboardEvent, close: () => void) => void;
}

/**
 * Fenêtre modale accessible (rôle dialog, focus piégé, Échap ferme la seule
 * fenêtre du dessus) ; renvoie le corps et une fonction de fermeture, sans
 * effet si la fenêtre est déjà fermée.
 */
export function modal(root: HTMLElement, title: string, opts: ModalOpts = {}): { body: HTMLElement; close: () => void; head: HTMLElement } {
  let open = true;
  const close = (): void => {
    if (!open) return;
    open = false;
    ov.remove();
    pop();
    opts.onClose?.();
  };
  const id = `dlg-${++dialogSeq}`;
  const xBtn = h('button.btn.ghost.small.x', { onclick: close, 'aria-label': 'Fermer' }, icon(ICONS.close, 'ic'));
  const head = h('header', {}, h('h2', { id }, title), xBtn);
  const body = h('div.scroll.col', { style: 'min-height:0;flex:1' });
  const box = h('div.modal.panel.ornate', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id, style: opts.wide ? 'width:min(980px,100%)' : '' }, head, body);
  if (opts.cls) box.classList.add(opts.cls);
  const ov = h('div.overlay', { onclick: (e: Event) => e.target === ov && close() }, box);
  root.append(ov);
  const pop = pushLayer(box, (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    opts.onKey?.(e, close);
  });
  return { body, close, head };
}

export const fmt = (n: number): string => Math.round(n).toLocaleString('fr-FR');

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
