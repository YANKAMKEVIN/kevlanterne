import type { ClassId } from '../core/types';
import { Rng } from '../core/rng';

/**
 * Illustrations : les peintures générées (assets/art/*.webp) sont utilisées
 * si elles existent ; sinon on peint une version procédurale sur canvas.
 */
const files = import.meta.glob('../assets/art/*.{webp,png,jpg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const byName = new Map<string, string>();
for (const [path, url] of Object.entries(files)) {
  const name = path.split('/').pop()?.replace(/\.(webp|png|jpg)$/, '') ?? '';
  byName.set(name, url);
}

export const artUrl = (name: string): string | undefined => byName.get(name);
export const portraitUrl = (cls: ClassId): string | undefined => byName.get(`portrait-${cls}`);

/** Fond peint : image si disponible, sinon canvas procédural. */
export function backdrop(kind: 'title' | 'town' | 'ending', w = 1600, hgt = 900): HTMLElement {
  const url = byName.get(kind);
  const el = document.createElement('div');
  el.className = 'backdrop';
  if (url) {
    el.style.backgroundImage = `linear-gradient(180deg, rgba(5,4,7,0.15), rgba(5,4,7,0.65)), url(${url})`;
    return el;
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = hgt;
  const g = c.getContext('2d');
  if (g) (kind === 'town' ? paintTown : paintShaft)(g, w, hgt, kind === 'ending');
  el.append(c);
  return el;
}

function glowAt(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): void {
  const grd = g.createRadialGradient(x, y, 0, x, y, r);
  grd.addColorStop(0, color);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = alpha;
  g.fillStyle = grd;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}

/** Le Puits : arches de pierre qui s’enfoncent vers une lueur lointaine. */
function paintShaft(g: CanvasRenderingContext2D, w: number, hh: number, dawn: boolean): void {
  const rng = new Rng(dawn ? 77 : 11);
  const sky = g.createLinearGradient(0, 0, 0, hh);
  sky.addColorStop(0, dawn ? '#2a1d14' : '#08070a');
  sky.addColorStop(0.55, dawn ? '#5a3418' : '#151017');
  sky.addColorStop(1, '#050406');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, hh);
  const cx = w / 2;
  const vy = hh * 0.52;
  glowAt(g, cx, vy, hh * 0.55, dawn ? 'rgba(255,200,120,0.9)' : 'rgba(255,170,80,0.8)', 0.55);
  // arches successives (de la plus lointaine à la plus proche)
  for (let i = 14; i >= 0; i--) {
    const k = Math.pow(1.23, i);
    const aw = (w * 0.95) / k;
    const ah = (hh * 1.15) / k;
    const x0 = cx - aw / 2;
    const y0 = vy - ah * 0.55;
    const lit = 0.3 + 0.7 * (1 - i / 14);
    const g0 = g.createLinearGradient(0, y0 - ah * 0.2, 0, y0 + ah * 1.2);
    g0.addColorStop(0, `rgb(${Math.round(14 + 30 * lit)},${Math.round(11 + 20 * lit)},${Math.round(11 + 14 * lit)})`);
    g0.addColorStop(1, `rgb(${Math.round(20 + 70 * lit)},${Math.round(15 + 46 * lit)},${Math.round(12 + 28 * lit)})`);
    g.fillStyle = g0;
    g.beginPath();
    g.rect(x0 - aw * 0.3, y0 - ah * 0.2, aw * 1.6, ah * 1.4);
    // ouverture de l’arche
    const ow = aw * 0.78;
    const oh = ah * 0.9;
    const ox = cx - ow / 2;
    const oy = y0 + ah * 0.08;
    g.moveTo(ox, oy + oh);
    g.lineTo(ox, oy + ow / 2);
    g.arc(cx, oy + ow / 2, ow / 2, Math.PI, 0);
    g.lineTo(ox + ow, oy + oh);
    g.closePath();
    g.fill('evenodd');
    // liseré éclairé par la lueur du fond
    g.strokeStyle = `rgba(255,180,100,${0.08 + 0.25 * (i / 14)})`;
    g.lineWidth = Math.max(1, 6 / k);
    g.beginPath();
    g.moveTo(ox, oy + oh);
    g.lineTo(ox, oy + ow / 2);
    g.arc(cx, oy + ow / 2, ow / 2, Math.PI, 0);
    g.lineTo(ox + ow, oy + oh);
    g.stroke();
    // pierres de l’arc
    g.strokeStyle = `rgba(0,0,0,${0.25 + 0.2 * (1 - i / 14)})`;
    g.lineWidth = Math.max(1, 3 / k);
    for (let s = 0; s <= 10; s++) {
      const a = Math.PI + (s / 10) * Math.PI;
      const r1 = ow / 2;
      const r2 = ow / 2 + aw * 0.07;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r1, oy + ow / 2 + Math.sin(a) * r1);
      g.lineTo(cx + Math.cos(a) * r2, oy + ow / 2 + Math.sin(a) * r2);
      g.stroke();
    }
  }
  // marches qui descendent
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    const y = hh - Math.pow(t, 0.75) * (hh - vy) * 0.95;
    const half = (w * 0.42) * (1 - t * 0.92);
    g.fillStyle = `rgba(${40 - t * 20},${30 - t * 15},${24 - t * 12},1)`;
    g.fillRect(cx - half, y - 10 * (1 - t) - 2, half * 2, 12 * (1 - t) + 3);
    g.fillStyle = `rgba(255,190,110,${0.12 * (1 - t)})`;
    g.fillRect(cx - half, y - 10 * (1 - t) - 2, half * 2, 2);
  }
  // quatre silhouettes, de dos, lanterne levée
  const base = hh * 0.94;
  const sc = hh / 900;
  const figs = [-120, -42, 36, 112];
  figs.forEach((dx, i) => {
    const x = cx + dx * sc;
    const ht = (128 + (i % 2) * 12) * sc;
    g.fillStyle = '#050406';
    g.beginPath();
    g.ellipse(x, base - ht + 16 * sc, 14 * sc, 16 * sc, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(x - 38 * sc, base);
    g.quadraticCurveTo(x - 40 * sc, base - ht * 0.6, x - 20 * sc, base - ht + 38 * sc);
    g.lineTo(x + 20 * sc, base - ht + 38 * sc);
    g.quadraticCurveTo(x + 42 * sc, base - ht * 0.6, x + 36 * sc, base);
    g.closePath();
    g.fill();
    if (i === 1) {
      // bras levé + lanterne
      g.strokeStyle = '#050406';
      g.lineWidth = 12 * sc;
      g.beginPath();
      g.moveTo(x + 16 * sc, base - ht + 50 * sc);
      g.lineTo(x + 46 * sc, base - ht - 10 * sc);
      g.stroke();
      glowAt(g, x + 50 * sc, base - ht + 12 * sc, 160 * sc, 'rgba(255,190,90,0.95)', 0.9);
      g.fillStyle = '#ffe2a0';
      g.fillRect(x + 43 * sc, base - ht, 14 * sc, 22 * sc);
    }
    if (i === 3) {
      g.strokeStyle = '#050406';
      g.lineWidth = 5 * sc;
      g.beginPath();
      g.moveTo(x + 30 * sc, base);
      g.lineTo(x + 40 * sc, base - ht - 20 * sc);
      g.stroke();
    }
    if (i === 0) {
      g.strokeStyle = '#050406';
      g.lineWidth = 4 * sc;
      g.beginPath();
      g.moveTo(x - 30 * sc, base - ht * 0.4);
      g.lineTo(x - 52 * sc, base - ht - 10 * sc);
      g.stroke();
    }
  });
  // poussière lumineuse
  for (let i = 0; i < 220; i++) {
    const x = cx + (rng.next() - 0.5) * w * 0.7;
    const y = rng.next() * hh;
    const d = Math.hypot(x - cx, y - vy) / (hh * 0.6);
    g.fillStyle = `rgba(255,214,150,${Math.max(0, 0.5 - d * 0.4) * rng.next()})`;
    g.fillRect(x, y, 2, 2);
  }
  const vig = g.createRadialGradient(cx, hh * 0.5, hh * 0.2, cx, hh * 0.5, w * 0.7);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.85)');
  g.fillStyle = vig;
  g.fillRect(0, 0, w, hh);
}

/** Morne : ville minière au crépuscule, chevalement au-dessus du Puits. */
function paintTown(g: CanvasRenderingContext2D, w: number, hh: number): void {
  const rng = new Rng(5);
  const sky = g.createLinearGradient(0, 0, 0, hh);
  sky.addColorStop(0, '#120f1c');
  sky.addColorStop(0.45, '#3a2433');
  sky.addColorStop(0.7, '#a0542c');
  sky.addColorStop(1, '#1a0f0c');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, hh);
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(255,240,220,${rng.next() * 0.5})`;
    g.fillRect(rng.next() * w, rng.next() * hh * 0.4, 1.5, 1.5);
  }
  glowAt(g, w * 0.5, hh * 0.72, w * 0.5, 'rgba(255,150,70,0.6)', 0.6);
  // collines
  const hill = (y: number, amp: number, color: string, seed: number): void => {
    const r = new Rng(seed);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, hh);
    for (let x = 0; x <= w; x += 20) g.lineTo(x, y + Math.sin(x * 0.004 + seed) * amp + r.next() * amp * 0.3);
    g.lineTo(w, hh);
    g.fill();
  };
  hill(hh * 0.62, 40, '#1d1219', 3);
  // chevalement du Puits
  const cx = w * 0.52;
  const top = hh * 0.2;
  const groundY = hh * 0.7;
  g.strokeStyle = '#0b0709';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(cx - 90, groundY);
  g.lineTo(cx - 20, top + 30);
  g.moveTo(cx + 90, groundY);
  g.lineTo(cx + 20, top + 30);
  g.moveTo(cx - 20, top + 30);
  g.lineTo(cx + 20, top + 30);
  for (let i = 1; i < 5; i++) {
    const y = top + 30 + ((groundY - top - 30) * i) / 5;
    const half = 20 + (70 * i) / 5;
    g.moveTo(cx - half, y);
    g.lineTo(cx + half, y - (groundY - top) / 5);
  }
  g.stroke();
  g.lineWidth = 6;
  g.beginPath();
  g.arc(cx, top + 18, 34, 0, Math.PI * 2);
  g.stroke();
  for (let a = 0; a < 8; a++) {
    g.beginPath();
    g.moveTo(cx, top + 18);
    g.lineTo(cx + Math.cos((a * Math.PI) / 4) * 34, top + 18 + Math.sin((a * Math.PI) / 4) * 34);
    g.stroke();
  }
  glowAt(g, cx, groundY - 10, 120, 'rgba(255,190,100,0.9)', 0.7);
  // maisons
  const houses = 26;
  for (let i = 0; i < houses; i++) {
    const x = (i / houses) * w + rng.next() * 20 - 10;
    if (Math.abs(x - cx) < 110) continue;
    const bw = 50 + rng.next() * 60;
    const bh = 50 + rng.next() * 80;
    const y = hh * 0.74 + rng.next() * 30;
    g.fillStyle = '#0c080a';
    g.fillRect(x, y - bh, bw, bh + hh);
    g.beginPath();
    g.moveTo(x - 6, y - bh);
    g.lineTo(x + bw / 2, y - bh - 24 - rng.next() * 20);
    g.lineTo(x + bw + 6, y - bh);
    g.fill();
    if (rng.chance(0.5)) g.fillRect(x + bw * 0.7, y - bh - 34, 8, 26);
    const win = 1 + rng.int(0, 2);
    for (let k = 0; k < win; k++) {
      const wx = x + 8 + rng.next() * (bw - 22);
      const wy = y - bh + 14 + rng.next() * (bh - 30);
      glowAt(g, wx + 5, wy + 6, 26, 'rgba(255,170,80,0.8)', 0.5);
      g.fillStyle = rng.chance(0.8) ? '#ffc070' : '#ff9a50';
      g.fillRect(wx, wy, 10, 12);
    }
  }
  // brume et fumées
  for (let i = 0; i < 6; i++) glowAt(g, rng.next() * w, hh * 0.78 + rng.next() * 60, 260, 'rgba(120,90,110,0.35)', 0.5);
  const fog = g.createLinearGradient(0, hh * 0.75, 0, hh);
  fog.addColorStop(0, 'rgba(10,7,9,0)');
  fog.addColorStop(1, 'rgba(10,7,9,0.95)');
  g.fillStyle = fog;
  g.fillRect(0, hh * 0.75, w, hh * 0.25);
}
