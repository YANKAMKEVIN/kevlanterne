import type * as THREE from 'three';
import { Rng } from '../core/rng';
import { canvas, crack, grainPixels, normalFrom, roundRect, SIZE, tex } from './texKit';

/**
 * Textures procédurales peintes sur canvas, une palette par zone.
 * Chaque surface fournit une couleur, un relief (normal map) et, selon la
 * zone, une carte d’émission (veines de sel, coutures de fonte, spores…).
 */
export interface ZoneStyle {
  id: number;
  stone: [string, string, string];
  mortar: string;
  floor: [string, string];
  ceil: [string, string];
  glow: string;
  glowKind: 'veins' | 'none' | 'seams' | 'spots' | 'gold';
  fog: number;
  fogColor: string;
  ambient: string;
  lantern: string;
  wet: boolean;
}

export const STYLES: Record<number, ZoneStyle> = {
  1: { id: 1, stone: ['#8c99a3', '#5f6d78', '#b9c6cc'], mortar: '#2a3238', floor: ['#6b7176', '#3e4448'], ceil: ['#3b444b', '#1e2428'], glow: '#7fe6ff', glowKind: 'veins', fog: 0.16, fogColor: '#081015', ambient: '#2c4556', lantern: '#ffd59a', wet: false },
  2: { id: 2, stone: ['#5d6b62', '#3c4842', '#7f8f80'], mortar: '#17201c', floor: ['#3e4a45', '#222b28'], ceil: ['#273330', '#121a18'], glow: '#5ef0c0', glowKind: 'spots', fog: 0.19, fogColor: '#050d0b', ambient: '#1d3b34', lantern: '#ffe1a8', wet: true },
  3: { id: 3, stone: ['#5a4e45', '#382f2a', '#7a6a58'], mortar: '#150f0c', floor: ['#3d342e', '#1f1915'], ceil: ['#2b231e', '#140f0c'], glow: '#ff8a2f', glowKind: 'seams', fog: 0.15, fogColor: '#120805', ambient: '#4a2612', lantern: '#ffcf8f', wet: false },
  4: { id: 4, stone: ['#4a4252', '#2d2735', '#6b5f74'], mortar: '#120e16', floor: ['#30293a', '#18131f'], ceil: ['#231c2b', '#0f0b14'], glow: '#c58cff', glowKind: 'spots', fog: 0.2, fogColor: '#0a0710', ambient: '#2e1d42', lantern: '#ffd9a0', wet: false },
  5: { id: 5, stone: ['#2c2a2e', '#151416', '#423f44'], mortar: '#060507', floor: ['#1f1d21', '#0d0c0e'], ceil: ['#141315', '#060507'], glow: '#ffcf6b', glowKind: 'gold', fog: 0.22, fogColor: '#040305', ambient: '#2a2418', lantern: '#ffd08a', wet: false },
};


export interface SurfaceSet {
  map: THREE.Texture;
  normal: THREE.Texture;
  emissive?: THREE.Texture;
}

/** Mur de pierres appareillées (ou plaques de fonte pour la zone 3). */
export function wallTextures(st: ZoneStyle, seed = 1): SurfaceSet {
  const rng = new Rng(seed * 977 + st.id * 13);
  const [c, g] = canvas();
  const [h, hg] = canvas();
  const [e, eg] = canvas();
  g.fillStyle = st.mortar;
  g.fillRect(0, 0, SIZE, SIZE);
  hg.fillStyle = '#000';
  hg.fillRect(0, 0, SIZE, SIZE);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, SIZE, SIZE);
  const plates = st.id === 3;
  const rows = plates ? 3 : 5;
  const rh = SIZE / rows;
  for (let r = 0; r < rows; r++) {
    const cols = plates ? 2 : rng.int(2, 3);
    const off = plates ? 0 : rng.next() * (SIZE / cols);
    for (let k = -1; k <= cols; k++) {
      const bw = SIZE / cols;
      const jitter = plates ? 0 : (rng.next() - 0.5) * bw * 0.25;
      const x = k * bw + off + jitter + 2.5;
      const y = r * rh + 2.5 + (plates ? 0 : (rng.next() - 0.5) * 3);
      const w = bw - 5 + (plates ? 0 : (rng.next() - 0.5) * 10);
      const hh = rh - 5;
      const tint = rng.next();
      const col = tint > 0.7 ? st.stone[2] : tint < 0.3 ? st.stone[1] : st.stone[0];
      const grad = g.createLinearGradient(x, y, x + w * 0.3, y + hh);
      grad.addColorStop(0, col);
      grad.addColorStop(1, st.stone[1]);
      g.fillStyle = grad;
      chipped(g, rng, x, y, w, hh, plates);
      g.fill();
      // arête éclairée en haut, ombre en bas
      g.strokeStyle = 'rgba(255,255,255,0.10)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x + 3, y + 1.5);
      g.lineTo(x + w - 3, y + 1.5);
      g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.beginPath();
      g.moveTo(x + 3, y + hh - 1);
      g.lineTo(x + w - 3, y + hh - 1);
      g.stroke();
      const hgrad = hg.createRadialGradient(x + w / 2, y + hh / 2, 2, x + w / 2, y + hh / 2, Math.max(w, hh) * 0.7);
      hgrad.addColorStop(0, '#e0e0e0');
      hgrad.addColorStop(1, '#7a7a7a');
      hg.fillStyle = hgrad;
      chipped(hg, rng, x, y, w, hh, plates);
      hg.fill();
      if (plates) {
        for (const [rx, ry] of [
          [x + 9, y + 9],
          [x + w - 9, y + 9],
          [x + 9, y + hh - 9],
          [x + w - 9, y + hh - 9],
        ] as [number, number][]) {
          g.fillStyle = '#9a7a4a';
          g.beginPath();
          g.arc(rx, ry, 3, 0, Math.PI * 2);
          g.fill();
          hg.fillStyle = '#fff';
          hg.beginPath();
          hg.arc(rx, ry, 3, 0, Math.PI * 2);
          hg.fill();
        }
      }
    }
  }
  grainPixels(g, rng, 26, 70);
  grainPixels(hg, rng, 40, 60);
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 1;
  for (let i = 0; i < 5; i++) crack(g, rng, rng.next() * SIZE, rng.next() * SIZE, 4);
  if (st.wet) {
    for (let i = 0; i < 6; i++) {
      const x = rng.next() * SIZE;
      const grad = g.createLinearGradient(x, 0, x, SIZE);
      grad.addColorStop(0, 'rgba(20,40,30,0.0)');
      grad.addColorStop(1, 'rgba(10,40,25,0.45)');
      g.fillStyle = grad;
      g.fillRect(x, rng.next() * SIZE * 0.5, 6 + rng.next() * 14, SIZE);
    }
  }
  drawGlow(st, rng, g, eg);
  return { map: tex(c), normal: tex(normalFrom(h, 3), false), ...(st.glowKind !== 'none' ? { emissive: tex(e) } : {}) };
}

/** Bloc aux arêtes ébréchées. */
function chipped(g: CanvasRenderingContext2D, rng: Rng, x: number, y: number, w: number, h: number, clean: boolean): void {
  if (clean) {
    roundRect(g, x, y, w, h, 3);
    return;
  }
  const j = () => (rng.next() - 0.5) * 4;
  g.beginPath();
  g.moveTo(x + 3 + j(), y + j());
  g.lineTo(x + w * 0.5 + j(), y + j() * 0.5);
  g.lineTo(x + w - 3 + j(), y + j());
  g.lineTo(x + w + j() * 0.5, y + h * 0.5 + j());
  g.lineTo(x + w - 2 + j(), y + h + j() * 0.5);
  g.lineTo(x + w * 0.5 + j(), y + h + j() * 0.5);
  g.lineTo(x + 2 + j(), y + h + j());
  g.lineTo(x + j() * 0.5, y + h * 0.5 + j());
  g.closePath();
}

function drawGlow(st: ZoneStyle, rng: Rng, g: CanvasRenderingContext2D, eg: CanvasRenderingContext2D): void {
  const kind = st.glowKind;
  if (kind === 'veins' || kind === 'gold') {
    for (let i = 0; i < (kind === 'gold' ? 2 : 2); i++) {
      for (const ctx of [g, eg]) {
        ctx.strokeStyle = st.glow;
        ctx.lineWidth = ctx === eg ? 1.6 : 1.1;
        ctx.globalAlpha = ctx === eg ? 0.8 : 0.45;
        crack(ctx, new Rng(i * 31 + st.id), rng.next() * SIZE, 0, 9);
      }
    }
    g.globalAlpha = eg.globalAlpha = 1;
  }
  if (kind === 'seams') {
    for (const ctx of [g, eg]) {
      ctx.fillStyle = st.glow;
      ctx.globalAlpha = ctx === eg ? 0.75 : 0.35;
      ctx.fillRect(0, SIZE / 3 - 2, SIZE, 3);
      ctx.fillRect(0, (2 * SIZE) / 3 - 2, SIZE, 3);
    }
    g.globalAlpha = eg.globalAlpha = 1;
  }
  if (kind === 'spots') {
    for (let i = 0; i < 16; i++) {
      const x = rng.next() * SIZE;
      const y = SIZE * (0.55 + rng.next() * 0.45);
      const r = 1.5 + rng.next() * 3.5;
      for (const ctx of [g, eg]) {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        grad.addColorStop(0, st.glow);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.globalAlpha = ctx === eg ? 0.9 : 0.5;
        ctx.beginPath();
        ctx.arc(x, y, r * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    g.globalAlpha = eg.globalAlpha = 1;
  }
}

/** Dalles de sol ou de plafond. */
export function slabTextures(st: ZoneStyle, ceiling: boolean, seed = 2): SurfaceSet {
  const rng = new Rng(seed * 131 + st.id * 7 + (ceiling ? 5 : 0));
  const [c, g] = canvas();
  const [h, hg] = canvas();
  const [base, dark] = ceiling ? st.ceil : st.floor;
  g.fillStyle = dark;
  g.fillRect(0, 0, SIZE, SIZE);
  hg.fillStyle = '#000';
  hg.fillRect(0, 0, SIZE, SIZE);
  const n = ceiling ? 2 : 2;
  const s = SIZE / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const grad = g.createRadialGradient(i * s + s / 2, j * s + s / 2, 4, i * s + s / 2, j * s + s / 2, s * 0.8);
      grad.addColorStop(0, base);
      grad.addColorStop(1, dark);
      g.fillStyle = grad;
      chipped(g, rng, i * s + 3, j * s + 3, s - 6, s - 6, false);
      g.fill();
      hg.fillStyle = '#aaa';
      chipped(hg, rng, i * s + 3, j * s + 3, s - 6, s - 6, false);
      hg.fill();
    }
  grainPixels(g, rng, 24, 60);
  grainPixels(hg, rng, 40, 50);
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  for (let i = 0; i < 4; i++) crack(g, rng, rng.next() * SIZE, rng.next() * SIZE, 4);
  if (!ceiling && st.wet) {
    for (let i = 0; i < 5; i++) {
      g.fillStyle = 'rgba(120,200,180,0.08)';
      g.beginPath();
      g.ellipse(rng.next() * SIZE, rng.next() * SIZE, 20 + rng.next() * 30, 10 + rng.next() * 16, rng.next() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  return { map: tex(c), normal: tex(normalFrom(h, 1.6), false) };
}
