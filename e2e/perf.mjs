/**
 * Mesures de performance dans le navigateur : temps d’image sur le premier
 * étage, mémoire GPU (géométries, textures, programmes) après deux passages
 * sur les 12 étages (une fuite ferait grimper les compteurs au second
 * passage), et baisse automatique de qualité quand les images ralentissent.
 * Les chiffres sont écrits dans e2e/out/perf.json.
 */
import { writeFileSync } from 'node:fs';
import { canvasContrast, check, createGame, newPage, OUT } from './lib.mjs';

const closeOverlays = (page) => page.evaluate(() => document.querySelectorAll('.overlay').forEach((o) => o.remove()));
const dive = async (page) => {
  await page.click('[data-floor="1"]');
  await page.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon');
  await closeOverlays(page);
};

/** Durées d’image mesurées dans la page pendant `ms` millisecondes. */
const frameTimes = (page, ms) =>
  page.evaluate(
    (dur) =>
      new Promise((done) => {
        const d = [];
        let last = performance.now();
        const t0 = last;
        const tick = (now) => {
          d.push(now - last);
          last = now;
          if (now - t0 < dur) requestAnimationFrame(tick);
          else {
            d.sort((a, b) => a - b);
            const avg = d.reduce((a, b) => a + b, 0) / d.length;
            done({ frames: d.length, avgMs: avg, p95Ms: d[Math.floor(d.length * 0.95)] ?? 0, fps: 1000 / avg });
          }
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );

const gpu = (page) =>
  page.evaluate(() => {
    const r = window.__kevlanterne.app.view.renderer;
    const heap = performance.memory?.usedJSHeapSize ?? 0;
    return { geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs?.length ?? 0, heapMB: Math.round(heap / 1048576) };
  });

async function tour(page) {
  for (let f = 1; f <= 12; f++) {
    await page.evaluate((n) => window.__kevlanterne.warp(n), f);
    await page.waitForFunction((n) => window.__kevlanterne.state().location.floor === n, f);
    // deux images rendues : la scène de l’étage est construite et dessinée
    const f0 = await page.evaluate(() => window.__kevlanterne.app.framesRendered);
    await page.waitForFunction((x) => window.__kevlanterne.app.framesRendered > x + 1, f0, { timeout: 20000 });
  }
  await closeOverlays(page);
  return gpu(page);
}

async function measures(browser) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 720 } });
  await createGame(page);
  await dive(page);
  await page.waitForTimeout(500);
  const t = await frameTimes(page, 3000);
  const start = await gpu(page);
  check(t.frames > 3, `perf : ${t.frames} images en 3 s sur l’étage 1 (moyenne ${t.avgMs.toFixed(1)} ms, 95 % sous ${t.p95Ms.toFixed(1)} ms ; rendu logiciel)`);
  const first = await tour(page);
  const second = await tour(page);
  const same = first.geometries === second.geometries && first.textures === second.textures && first.programs === second.programs;
  check(
    same,
    `mémoire GPU stable sur 2 × 12 étages (géométries ${first.geometries} → ${second.geometries}, textures ${first.textures} → ${second.textures}, programmes ${first.programs} → ${second.programs})`,
  );
  check(second.textures < 200 && second.geometries < 400, `mémoire GPU bornée après 24 étages (${second.textures} textures, ${second.geometries} géométries)`);
  writeFileSync(OUT + 'perf.json', JSON.stringify({ frame: t, gpu: { start, afterTour1: first, afterTour2: second } }, null, 2));
  check(errors.length === 0, `perf : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

async function adaptive(browser) {
  // qualité « auto » sur un poste de bureau = haute ; le rendu logiciel est trop lent → baisse
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 720 } }, null, { adaptive: true });
  await createGame(page);
  await dive(page);
  const q0 = await page.evaluate(() => ({ name: window.__kevlanterne.app.view.quality.name, ratio: window.__kevlanterne.app.view.renderer.getPixelRatio() }));
  const lowered = await page
    .waitForFunction(() => window.__kevlanterne.app.view?.quality.name !== 'haute', null, { timeout: 90000, polling: 500 })
    .then(() => true, () => false);
  const q1 = await page.evaluate(() => ({ name: window.__kevlanterne.app.view?.quality.name, avg: window.__kevlanterne.app.adapt.lastAvgMs }));
  check(q0.name === 'haute' && lowered, `qualité auto : images lentes (${q1.avg.toFixed(0)} ms) → palier ${q0.name} abaissé à ${q1.name}`);
  const toastSeen = await page.evaluate(() => [...document.querySelectorAll('.toast')].some((t) => /qualité graphique abaissée/.test(t.textContent ?? '')));
  check(toastSeen, 'qualité auto : le joueur est prévenu');
  const f0 = await page.evaluate(() => window.__kevlanterne.app.framesRendered);
  const resumed = await page.waitForFunction((x) => window.__kevlanterne.app.framesRendered > x + 2, f0, { timeout: 10000 }).then(() => true, () => false);
  const c = await canvasContrast(page);
  check(resumed && c.std > 6, `qualité auto : le donjon est toujours rendu après la baisse (luminance ± ${c.std.toFixed(1)})`);
  check(errors.length === 0, `qualité auto : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();

  // choix manuel « haute » : jamais modifié, même lent
  const manual = () => localStorage.setItem('kevlanterne.settings', JSON.stringify({ quality: 'haute' }));
  const m = await newPage(browser, { viewport: { width: 1280, height: 720 } }, manual, { adaptive: true });
  await createGame(m.page);
  await dive(m.page);
  const f1 = await m.page.evaluate(() => window.__kevlanterne.app.framesRendered);
  // assez d’images pour qu’une baisse ait eu lieu en « auto » (échauffement 30 + fenêtre 90)
  await m.page.waitForFunction((x) => window.__kevlanterne.app.framesRendered > x + 160, f1, { timeout: 90000, polling: 500 }).catch(() => {});
  const kept = await m.page.evaluate(() => ({ name: window.__kevlanterne.app.view.quality.name, frames: window.__kevlanterne.app.framesRendered }));
  check(kept.name === 'haute' && kept.frames > f1 + 160, `qualité choisie à la main : reste « ${kept.name} » après ${kept.frames - f1} images lentes`);
  await m.ctx.close();
}

export async function perf(browser) {
  await measures(browser);
  await adaptive(browser);
}
