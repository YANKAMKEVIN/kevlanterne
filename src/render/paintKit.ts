import type { Rng } from '../core/rng';
import type { MonsterDef } from '../data/monsters';

export const S = 512;
export type G = CanvasRenderingContext2D;

/* ------------------------------------------------------------------ */
/* Outils de peinture                                                   */
/* ------------------------------------------------------------------ */

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Remplit le chemin courant d’un modelé radial (lumière en haut à gauche). */
export function model(g: G, base: string, cx: number, cy: number, r: number): void {
  const grad = g.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.05, cx, cy, r * 1.15);
  grad.addColorStop(0, shade(base, 0.35));
  grad.addColorStop(0.55, base);
  grad.addColorStop(1, shade(base, -0.65));
  g.fillStyle = grad;
  g.fill();
}

/** Liseré lumineux sur le bord droit/haut de la silhouette (lumière de la lanterne). */
export function rim(g: G, accent: string, x0: number, y0: number, x1: number, y1: number, alpha = 0.55): void {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.78, 'rgba(0,0,0,0)');
  grad.addColorStop(1, accent);
  g.globalAlpha = alpha;
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  g.restore();
}

/** Grain de matière (écailles, pores, poussière) appliqué sur ce qui est déjà peint. */
export function grain(g: G, rng: Rng, n: number, color: string, alpha: number, r = 2.2): void {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * rng.next();
    g.beginPath();
    g.arc(rng.next() * S, rng.next() * S, 0.6 + rng.next() * r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

export function eyes(g: G, color: string, pts: [number, number, number][]): void {
  g.save();
  g.shadowColor = color;
  g.shadowBlur = 28;
  for (const [x, y, r] of pts) {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

export function glowBlob(g: G, x: number, y: number, r: number, color: string, alpha = 0.6): void {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = alpha;
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function crystal(g: G, x: number, y: number, h: number, w: number, color: string, tilt: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.beginPath();
  g.moveTo(0, -h);
  g.lineTo(w, -h * 0.25);
  g.lineTo(w * 0.6, 0);
  g.lineTo(-w * 0.6, 0);
  g.lineTo(-w, -h * 0.25);
  g.closePath();
  const grad = g.createLinearGradient(-w, -h, w, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.4, color);
  grad.addColorStop(1, shade(color, -0.6));
  g.fillStyle = grad;
  g.shadowColor = color;
  g.shadowBlur = 16;
  g.fill();
  g.restore();
}

/* ------------------------------------------------------------------ */
/* Archétypes                                                          */
/* ------------------------------------------------------------------ */

export type Painter = (g: G, rng: Rng, body: string, accent: string, eye: string, m: MonsterDef) => void;
