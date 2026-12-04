import { ZONES } from '../data/floors';
import { gateOpen, isSeen, progressOf, tile, type Floor } from '../core/floor';
import type { GameState } from '../core/types';
import { cellKey } from '../core/types';

/** Carte dessinée à la main : seules les cases vues apparaissent. */
export interface MapOpts {
  /** Taille d’une case en px (canvas). */
  cell: number;
  /** Centre sur le joueur avec ce rayon (minicarte) ; sinon carte entière. */
  radius?: number;
  legend?: boolean;
}

/** L’épreuve tirée sur papier : os et encre noire, comme le reste de l’interface. */
const PAPER = '#e6dfcf';
const INK = '#0c0b0a';
/** La Compagnie porte la flamme : sa flèche est la seule tache vive de la carte. */
const FLAMME = '#f08a24';

export function drawMap(c: HTMLCanvasElement, s: GameState, f: Floor, o: MapOpts): void {
  const loc = s.location.kind === 'dungeon' ? s.location : null;
  const px = loc?.x ?? 0;
  const py = loc?.y ?? 0;
  const R = o.radius;
  const cols = R ? R * 2 + 1 : f.w;
  const rows = R ? R * 2 + 1 : f.h;
  const ox = R ? px - R : 0;
  const oy = R ? py - R : 0;
  const cs = o.cell;
  const pad = R ? 0 : cs;
  c.width = cols * cs + pad * 2;
  c.height = rows * cs + pad * 2;
  const g = c.getContext('2d');
  if (!g) return;
  const p = progressOf(s, f);
  const zone = ZONES[f.zone - 1] ?? ZONES[0];
  const mini = !!R;
  // fond parchemin ou nuit
  g.fillStyle = INK;
  g.fillRect(0, 0, c.width, c.height);
  const X = (x: number) => pad + (x - ox) * cs;
  const Y = (y: number) => pad + (y - oy) * cs;
  const floorCol = mini ? 'rgba(230,223,207,0.85)' : PAPER;
  for (let y = oy; y < oy + rows; y++)
    for (let x = ox; x < ox + cols; x++) {
      if (x < 0 || y < 0 || x >= f.w || y >= f.h) continue;
      if (!isSeen(p, f, x, y)) continue;
      const t = tile(f, x, y);
      const k = cellKey(x, y);
      const wall = t === '#' || (t === 'S' && !p.opened.includes(k));
      if (wall) {
        g.fillStyle = mini ? '#3a362f' : '#5a5248';
        g.fillRect(X(x), Y(y), cs, cs);
        continue;
      }
      g.fillStyle = t === '~' ? (f.zone === 3 ? '#a8401c' : '#1e3c52') : t === 'D' ? '#57506a' : floorCol;
      g.fillRect(X(x), Y(y), cs, cs);
      drawMark(g, s, f, x, y, X(x), Y(y), cs, zone.color);
    }
  // quadrillage léger
  if (!mini && cs >= 10) {
    g.strokeStyle = 'rgba(12,11,10,0.15)';
    g.lineWidth = 1;
    for (let x = 0; x <= cols; x++) {
      g.beginPath();
      g.moveTo(pad + x * cs + 0.5, pad);
      g.lineTo(pad + x * cs + 0.5, pad + rows * cs);
      g.stroke();
    }
    for (let y = 0; y <= rows; y++) {
      g.beginPath();
      g.moveTo(pad, pad + y * cs + 0.5);
      g.lineTo(pad + cols * cs, pad + y * cs + 0.5);
      g.stroke();
    }
  }
  if (loc) arrow(g, X(px) + cs / 2, Y(py) + cs / 2, cs * 0.42, loc.dir, FLAMME);
}

export type MarkShape = 'rond' | 'carre' | 'losange' | 'anneau';
/** Forme de chaque repère de la carte : jamais la couleur seule. */
export const MARKS = { coffre: 'carre', fontaine: 'rond', autel: 'losange', passage: 'anneau' } as const satisfies Record<string, MarkShape>;
/** Légende de la carte complète, avec les mêmes formes. */
export const MAP_LEGEND = '▲ montée · ▼ descente · ■ coffre · ● fontaine · ◆ autel · ◎ passage · ! ennemi redoutable · ✎ note · ⚿ serrure · ⚷ clé';

function drawMark(g: CanvasRenderingContext2D, s: GameState, f: Floor, x: number, y: number, X: number, Y: number, cs: number, zc: string): void {
  const t = tile(f, x, y);
  const p = progressOf(s, f);
  const k = cellKey(x, y);
  const m = cs / 2;
  // chaque repère a sa forme en plus de sa couleur (lisible par les daltoniens)
  const dot = (color: string, r = 0.22, shape: MarkShape = 'rond'): void => {
    g.fillStyle = color;
    g.beginPath();
    const R = cs * r;
    if (shape === 'carre') g.rect(X + m - R, Y + m - R, R * 2, R * 2);
    else if (shape === 'losange') {
      g.moveTo(X + m, Y + m - R * 1.25);
      g.lineTo(X + m + R * 1.25, Y + m);
      g.lineTo(X + m, Y + m + R * 1.25);
      g.lineTo(X + m - R * 1.25, Y + m);
      g.closePath();
    } else g.arc(X + m, Y + m, R, 0, Math.PI * 2);
    g.fill();
    if (shape === 'anneau') {
      g.fillStyle = INK;
      g.beginPath();
      g.arc(X + m, Y + m, R * 0.5, 0, Math.PI * 2);
      g.fill();
    }
  };
  const glyph = (ch: string, color: string): void => {
    g.fillStyle = color;
    g.font = `700 ${Math.round(cs * 0.8)}px "Alegreya Sans", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(ch, X + m, Y + m + 1);
  };
  if (t === '+' || (t === 'S' && p.opened.includes(k))) {
    g.fillStyle = '#7a4a22';
    const horiz = tile(f, x - 1, y) === '#' && tile(f, x + 1, y) === '#';
    if (horiz) g.fillRect(X, Y + m - cs * 0.12, cs, cs * 0.24);
    else g.fillRect(X + m - cs * 0.12, Y, cs * 0.24, cs);
  } else if (t === 'L') glyph(p.opened.includes(k) ? '' : '⚿', '#7a2a10');
  else if (/[1-9]/.test(t)) {
    if (!gateOpen(f, p, t)) {
      g.strokeStyle = '#3a3a44';
      g.lineWidth = Math.max(1, cs * 0.1);
      for (let i = 1; i < 4; i++) {
        g.beginPath();
        g.moveTo(X + (i * cs) / 4, Y);
        g.lineTo(X + (i * cs) / 4, Y + cs);
        g.stroke();
      }
    }
  } else if (t === '<') glyph('▲', INK);
  else if (t === '>') glyph('▼', '#8a2a14');
  else if (t === 'A') dot(zc, 0.3, MARKS.autel);
  else if (t === 'F') dot('#3a8ad0', 0.28, MARKS.fontaine);
  else if (t === 'C' && !p.chests.includes(k)) dot('#c08a2a', 0.22, MARKS.coffre);
  else if (t === 'T' && p.opened.includes(k)) glyph('×', '#8a2a14');
  else if (t === 'R') glyph('↻', '#5a3a6a');
  const o = f.objects.get(k);
  if (!o) return;
  switch (o.obj.kind) {
    case 'chest':
      if (!p.chests.includes(k)) dot('#d8a030', 0.22, MARKS.coffre);
      break;
    case 'lever':
      glyph(p.levers.includes(k) ? '⊥' : '⊤', '#3a3a44');
      break;
    case 'key':
      if (!p.pickups.includes(k)) glyph('⚷', '#a07010');
      break;
    case 'note':
    case 'npc':
      glyph('✎', '#5a3714');
      break;
    case 'merchant':
      glyph('$', '#2a6a2a');
      break;
    case 'teleport':
      dot('#7a5ad0', 0.28, MARKS.passage);
      break;
    case 'fixed':
      if (!p.fixed.includes(o.obj.id)) glyph(o.obj.boss ? '☠' : '!', '#a0200c');
      break;
    case 'lock':
      break;
  }
}

function arrow(g: CanvasRenderingContext2D, x: number, y: number, r: number, dir: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.rotate((dir * Math.PI) / 2);
  g.fillStyle = color;
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, r * 0.18);
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r * 0.8, r * 0.75);
  g.lineTo(0, r * 0.35);
  g.lineTo(-r * 0.8, r * 0.75);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** Part de l’étage déjà cartographiée (cases praticables vues). */
export function mapCompletion(s: GameState, f: Floor): number {
  const p = progressOf(s, f);
  let open = 0;
  let seen = 0;
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      if (tile(f, x, y) === '#') continue;
      open++;
      if (isSeen(p, f, x, y)) seen++;
    }
  return open ? seen / open : 1;
}
