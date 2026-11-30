/** Outils communs des parcours navigateur : serveur de prévisualisation, pages, vérifications. */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

export const PORT = Number(process.env.E2E_PORT) || 4173;
export const BASE = `http://localhost:${PORT}/`;
export const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

/** Rendu WebGL logiciel (SwiftShader) : fonctionne sans GPU, en CI comme en local. */
export const LAUNCH = {
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
};

let serverExited = false;

export function startServer() {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
  server.on('exit', () => (serverExited = true));
  const stop = () => server.kill('SIGTERM');
  process.on('exit', stop);
  return stop;
}

/**
 * Attend notre serveur. Machine partagée : si le port est déjà pris, le nôtre
 * s’arrête (--strictPort) et on refuse de tester la page d’un autre projet.
 */
export async function waitServer() {
  for (let i = 0; i < 60; i++) {
    if (serverExited) throw new Error(`Le serveur de prévisualisation n’a pas démarré : port ${PORT} déjà pris ? (E2E_PORT pour en choisir un autre)`);
    try {
      const r = await fetch(BASE);
      if (r.ok) {
        if (!(await r.text()).includes('<title>Lanterne Noire')) throw new Error(`Le port ${PORT} sert une autre page que Lanterne Noire`);
        return;
      }
    } catch (e) {
      if (String(e.message).includes('autre page')) throw e;
      /* pas encore prêt */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Serveur de prévisualisation injoignable');
}

let failures = 0;
export const check = (ok, msg) => {
  console.log(`${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) failures++;
};
export const fail = () => failures++;
export const failureCount = () => failures;

/**
 * Nouvelle page isolée. Par défaut la qualité graphique reste fixe : le rendu
 * logiciel (≈ 10 images/s) ferait sinon baisser la qualité « auto » en cours de
 * test ; `{ adaptive: true }` garde la baisse automatique (test dédié).
 */
export async function newPage(browser, opts, init, { adaptive = false } = {}) {
  const ctx = await browser.newContext(opts);
  if (!adaptive) await ctx.addInitScript(() => (window.__kevlanterneFixedQuality = true));
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  // E2E_CPU_THROTTLE=6 : simule un runner (ou un téléphone) lent sur toutes les pages
  if (process.env.E2E_CPU_THROTTLE) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.E2E_CPU_THROTTLE) });
  }
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  return { ctx, page, errors };
}

export const screen = (page) => page.evaluate(() => window.__kevlanterne.screen());
export const state = (page) => page.evaluate(() => window.__kevlanterne.state());

export async function createGame(page) {
  await page.goto(BASE);
  await page.waitForSelector('[data-btn=new]');
  await page.click('[data-btn=new]');
  await page.click('[data-slot="0"]');
  await page.waitForSelector('[data-btn=start]');
  await page.click('[data-cls=rodeuse]');
  await page.click('[data-btn=start]');
  for (let i = 0; i < 4; i++) await page.click('[data-btn=story-next]');
  await page.waitForSelector('[data-place=puits]');
}

/** Termine un combat en cours en mode automatique. */
export async function finishBattle(page) {
  await page.click('.cmd .btn:has-text("Tout auto")');
  await page.waitForSelector('[data-btn=results-ok]', { timeout: 60000 });
  await page.click('[data-btn=results-ok]');
}

/**
 * Le canvas 3D affiche-t-il vraiment une image ? On décode une capture dans
 * la page et on mesure l’écart des luminances (une image noire ou unie échoue).
 */
export async function canvasContrast(page) {
  const png = await page.screenshot({ type: 'png' });
  const b64 = png.toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 90;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    let sq = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      sum += l;
      sq += l * l;
    }
    const mean = sum / n;
    return { mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
  }, b64);
}
