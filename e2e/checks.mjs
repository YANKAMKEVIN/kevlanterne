/**
 * Vérifications ciblées dans le navigateur : rendu WebGL réel, pause quand
 * l’onglet est caché, pas de fuite de lumières, sauvegarde corrompue ou
 * stockage interdit, gestes tactiles et écrans sur mobile.
 */
import { a11y } from './a11y.mjs';
import { affichage } from './affichage.mjs';
import { grille } from './grille.mjs';
import { manette } from './manette.mjs';
import { perf } from './perf.mjs';
import { visual } from './visual.mjs';
import { BASE, canvasContrast, check, createGame, newPage, OUT, screen, state } from './lib.mjs';

const dive = async (page, tap = false) => {
  await (tap ? page.tap('[data-floor="1"]') : page.click('[data-floor="1"]'));
  await page.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon');
  await page.waitForTimeout(700);
};
const closeOverlays = (page) => page.evaluate(() => document.querySelectorAll('.overlay').forEach((o) => o.remove()));
const frames = (page) => page.evaluate(() => window.__kevlanterne.app.framesRendered);

async function webgl(browser) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 720 } });
  await createGame(page);
  await dive(page);
  await closeOverlays(page);
  const info = await page.evaluate(() => {
    const r = window.__kevlanterne.app.view.renderer;
    return { lost: r.getContext().isContextLost(), triangles: r.info.render.triangles, calls: r.info.render.calls, ratio: r.getPixelRatio() };
  });
  check(!info.lost && info.triangles > 0 && info.calls > 0, `WebGL : contexte actif, ${info.calls} appels de dessin, ${info.triangles} triangles`);
  check(info.ratio <= 2, `WebGL : densité de pixels plafonnée (${info.ratio})`);
  const c = await canvasContrast(page);
  check(c.std > 6 && c.mean > 4, `WebGL : l’image du donjon n’est ni noire ni unie (luminance ${c.mean.toFixed(1)} ± ${c.std.toFixed(1)})`);
  await page.screenshot({ path: OUT + 'webgl.png' });

  // onglet caché : plus aucune image rendue ni temps de jeu compté
  const [f0, t0] = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    const k = window.__kevlanterne;
    return [k.app.framesRendered, k.state().stats.playTime];
  });
  await page.waitForTimeout(600);
  const f1 = await frames(page);
  const t1 = (await state(page)).stats.playTime;
  check(f1 === f0 && t1 === t0, `onglet caché : rendu en pause (${f1 - f0} image, +${(t1 - t0).toFixed(2)} s)`);
  const saved = await page.evaluate(() => !!localStorage.getItem('kevlanterne.slot.0'));
  check(saved, 'onglet caché : sauvegarde automatique');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  // runner chargé : on attend jusqu’à 5 s que quelques images soient rendues
  const resumed = await page
    .waitForFunction((f) => window.__kevlanterne.app.framesRendered > f + 2, f1, { timeout: 5000 })
    .then(() => true, () => false);
  check(resumed, 'onglet visible : le rendu reprend');

  // reconstruire l’étage plusieurs fois ne multiplie pas les sources lumineuses
  const counts = await page.evaluate(() => {
    const app = window.__kevlanterne.app;
    const out = [];
    for (let i = 0; i < 5; i++) {
      app.view.sig = '';
      app.syncView();
      out.push(app.view.emitterCount);
    }
    return out;
  });
  check(new Set(counts).size === 1, `reconstruction d’étage : ${counts[0]} sources lumineuses, stables`);
  check(errors.length === 0, `WebGL : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

async function corruptedSave(browser) {
  const init = () => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kevlanterne.slot.0', '{"v":2,"sum":"00000000","data":{corrompu');
      localStorage.setItem('kevlanterne.settings', 'pas du json');
      sessionStorage.setItem('seeded', '1');
    }
  };
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 720 } }, init);
  await page.goto(BASE);
  await page.waitForSelector('[data-btn=new]');
  check((await screen(page)) === 'title', 'sauvegarde corrompue : l’écran titre s’affiche');
  const cont = await page.$('[data-btn=continue]');
  if (cont && (await cont.isEnabled())) {
    await cont.click();
    await page.waitForTimeout(300);
    check((await screen(page)) === 'title', 'sauvegarde corrompue : on reste sur le titre (message d’erreur)');
  }
  await page.click('[data-btn=new]');
  await page.click('[data-slot="0"]');
  await page.waitForSelector('[data-btn=start]');
  check(true, 'sauvegarde corrompue : une nouvelle partie peut écraser l’emplacement');
  check(errors.length === 0, `sauvegarde corrompue : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

async function noStorage(browser) {
  const init = () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Accès refusé', 'SecurityError');
      },
    });
  };
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 720 } }, init);
  await createGame(page);
  check((await screen(page)) === 'town', 'stockage interdit : la partie démarre quand même (sauvegarde en mémoire)');
  await dive(page);
  check((await screen(page)) === 'dungeon', 'stockage interdit : descente au donjon');
  check(errors.length === 0, `stockage interdit : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

async function mobileScreens(browser) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  await createGame(page);
  await dive(page, true);
  await closeOverlays(page);
  const ratio = await page.evaluate(() => window.__kevlanterne.app.view.renderer.getPixelRatio());
  check(ratio <= 1.5, `mobile : densité de pixels plafonnée à ${ratio} sur un écran ×3`);

  // geste de balayage sur la vue 3D (CDP : vrai toucher, pas un clic simulé)
  const cdp = await ctx.newCDPSession(page);
  // Les horodatages CDP fixent l’heure réelle du toucher (event.timeStamp) : le
  // geste dure 120 ms comme sous un doigt, même si le rendu logiciel du runner
  // met plusieurs centaines de millisecondes à livrer chaque événement.
  const swipe = async (x0, y0, x1, y1, ms = 120) => {
    const t = Date.now() / 1000;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }], timestamp: t });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1, y: y1 }], timestamp: t + ms / 2000 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t + ms / 1000 });
    await page.waitForTimeout(350);
  };
  const dir = () => state(page).then((s) => s.location.dir);
  const d0 = await dir();
  await swipe(120, 330, 280, 330);
  // l’orientation se lit quand le jeu a traité le geste (runner lent), 3 s au plus
  const d1 = await page
    .waitForFunction((d) => window.__kevlanterne.state().location.dir !== d, d0, { timeout: 3000 })
    .then(dir, dir);
  check(d1 !== d0, `mobile : balayage horizontal sur la vue 3D = pivot (${d0} → ${d1})`);
  // un appui glissé trop lent (1,2 s) n’est pas un balayage : ignoré
  await swipe(120, 330, 280, 330, 1200);
  await page.waitForTimeout(500);
  check((await dir()) === d1, 'mobile : geste de plus de 0,7 s ignoré (appui long)');
  const p0 = (await state(page)).stats.steps;
  // vers le haut = avancer ; contre un mur, on pivote et on réessaie
  for (let i = 0; i < 4 && (await state(page)).stats.steps === p0; i++) {
    await swipe(200, 440, 200, 300);
    if ((await state(page)).stats.steps === p0) await swipe(120, 330, 280, 330);
  }
  const p1 = (await state(page)).stats.steps;
  check(p1 > p0, `mobile : balayage vers le haut = avancer (${p1 - p0} pas)`);

  const sheets = [
    ['[data-act=map]', '.map-canvas', 'carte'],
    ['[data-act=party]', '.sheet', 'fiche d’équipe'],
    ['[data-act=menu]', '.overlay', 'menu'],
  ];
  for (const [btn, sel, name] of sheets) {
    await page.tap(btn);
    await page.waitForTimeout(300);
    const shown = !!(await page.$(sel));
    check(shown && (await noScroll()), `mobile : ${name} ouvert(e) sans défilement horizontal`);
    await page.screenshot({ path: OUT + `mobile-${name.split(' ')[0].replace('’', '')}.png` });
    await closeOverlays(page);
  }
  check(errors.length === 0, `mobile (écrans) : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

export async function checks(browser) {
  // E2E_ONLY=a11y : seulement le clavier et les cibles tactiles
  if (process.env.E2E_ONLY === 'a11y') return a11y(browser);
  // E2E_ONLY=manette : seulement la partie à la manette
  if (process.env.E2E_ONLY === 'manette') return manette(browser);
  // E2E_ONLY=grille : seulement la grille top 10 (accueil, premier pas guidé, contrastes, cibles)
  if (process.env.E2E_ONLY === 'grille') return grille(browser);
  // E2E_ONLY=affichage : seulement les chevauchements de textes et les consignes clavier sur tactile
  if (process.env.E2E_ONLY === 'affichage') return affichage(browser);
  await grille(browser);
  await affichage(browser);
  await webgl(browser);
  await corruptedSave(browser);
  await noStorage(browser);
  await mobileScreens(browser);
  await a11y(browser);
  await manette(browser);
  await visual(browser);
  await perf(browser);
}
