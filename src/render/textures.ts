import * as THREE from 'three';
import { Rng } from '../core/rng';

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

const SIZE = 256;

function canvas(size = SIZE): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) throw new Error('Canvas 2D indisponible');
  return [c, g];
}

function noise(g: CanvasRenderingContext2D, rng: Rng, count: number, color: string, alpha: number, maxR: number, size = SIZE): void {
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    g.globalAlpha = alpha * rng.next();
    const r = rng.next() * maxR + 0.4;
    g.beginPath();
    g.arc(rng.next() * size, rng.next() * size, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** Bruit fin par pixel + nuages basse fréquence (matière réaliste, sans « points »). */
function grainPixels(g: CanvasRenderingContext2D, rng: Rng, fine: number, cloud: number, size = SIZE): void {
  const img = g.getImageData(0, 0, size, size);
  const cells = 8;
  const grid: number[] = [];
  for (let i = 0; i < (cells + 1) * (cells + 1); i++) grid.push(rng.next() - 0.5);
  const at = (i: number, j: number) => grid[(j % (cells + 1)) * (cells + 1) + (i % (cells + 1))] ?? 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells;
      const fy = (y / size) * cells;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = fx - ix;
      const ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const v = at(ix, iy) * (1 - sx) * (1 - sy) + at(ix + 1, iy) * sx * (1 - sy) + at(ix, iy + 1) * (1 - sx) * sy + at(ix + 1, iy + 1) * sx * sy;
      const n = (rng.next() - 0.5) * fine + v * cloud;
      const i = (y * size + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, (img.data[i] ?? 0) + n));
      img.data[i + 1] = Math.max(0, Math.min(255, (img.data[i + 1] ?? 0) + n));
      img.data[i + 2] = Math.max(0, Math.min(255, (img.data[i + 2] ?? 0) + n));
    }
  g.putImageData(img, 0, 0);
}

/** Normal map approximative tirée de la luminance de la carte de relief. */
function normalFrom(height: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
  const w = height.width;
  const src = height.getContext('2d')?.getImageData(0, 0, w, w);
  const [c, g] = canvas(w);
  if (!src) return c;
  const out = g.createImageData(w, w);
  const L = (x: number, y: number) => {
    const i = (((y + w) % w) * w + ((x + w) % w)) * 4;
    return ((src.data[i] ?? 0) + (src.data[i + 1] ?? 0) + (src.data[i + 2] ?? 0)) / 765;
  };
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const dx = (L(x + 1, y) - L(x - 1, y)) * strength;
      const dy = (L(x, y + 1) - L(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out.data[i] = Math.round((-dx / len) * 127 + 128);
      out.data[i + 1] = Math.round((dy / len) * 127 + 128);
      out.data[i + 2] = Math.round((1 / len) * 127 + 128);
      out.data[i + 3] = 255;
    }
  g.putImageData(out, 0, 0);
  return c;
}

function tex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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

/** Planches cerclées de fer pour les portes. */
export function doorTexture(): THREE.Texture {
  const rng = new Rng(77);
  const [c, g] = canvas(128);
  g.fillStyle = '#2a1c12';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 5; i++) {
    const grad = g.createLinearGradient(i * 25.6, 0, i * 25.6 + 25, 0);
    grad.addColorStop(0, '#5a3d26');
    grad.addColorStop(0.5, '#6f4c30');
    grad.addColorStop(1, '#3d2919');
    g.fillStyle = grad;
    g.fillRect(i * 25.6 + 1, 0, 24, 128);
  }
  noise(g, rng, 900, '#000', 0.25, 1.2, 128);
  g.fillStyle = '#1b1612';
  g.fillRect(0, 22, 128, 9);
  g.fillRect(0, 96, 128, 9);
  g.fillStyle = '#8a7a62';
  for (const y of [26, 100]) for (let x = 8; x < 128; x += 24) g.fillRect(x, y - 1, 3, 3);
  g.fillStyle = '#c9a45c';
  g.beginPath();
  g.arc(100, 64, 5, 0, Math.PI * 2);
  g.fill();
  return tex(c);
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function crack(g: CanvasRenderingContext2D, rng: Rng, x: number, y: number, segs: number): void {
  g.beginPath();
  g.moveTo(x, y);
  let a = rng.next() * Math.PI * 2;
  for (let i = 0; i < segs; i++) {
    a += (rng.next() - 0.5) * 1.4;
    x += Math.cos(a) * (8 + rng.next() * 18);
    y += Math.sin(a) * (8 + rng.next() * 18);
    g.lineTo(x, y);
  }
  g.stroke();
}

/** Halo radial réutilisable (lueurs, particules). */
export function glowTexture(color = '#ffffff'): THREE.Texture {
  const [c, g] = canvas(64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, color);
  grad.addColorStop(0.35, color + '88');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
