import * as THREE from 'three';
import { Rng } from '../core/rng';

/** Outils de peinture des textures procédurales (toile, bruit, grain, relief) et petites textures. */

export const SIZE = 256;

export function canvas(size = SIZE): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) throw new Error('Canvas 2D indisponible');
  return [c, g];
}

export function noise(g: CanvasRenderingContext2D, rng: Rng, count: number, color: string, alpha: number, maxR: number, size = SIZE): void {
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
export function grainPixels(g: CanvasRenderingContext2D, rng: Rng, fine: number, cloud: number, size = SIZE): void {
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
export function normalFrom(height: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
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

export function tex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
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

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function crack(g: CanvasRenderingContext2D, rng: Rng, x: number, y: number, segs: number): void {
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
