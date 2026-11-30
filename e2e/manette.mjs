/**
 * Une partie menée à la manette seule (manette simulée : `navigator.getGamepads`
 * remplacé avant le chargement) : titre, emplacement, création, prologue,
 * Morne, menu et options, descente, déplacements, carte, combat, résultats.
 */
import { BASE, check, newPage, screen, state } from './lib.mjs';

/** Manette « standard » pilotée par le test : `window.__pad.down` liste les boutons tenus. */
function fakePad() {
  const IDX = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
  window.__pad = { down: [], axes: [0, 0], reads: 0 };
  window.__errs = [];
  window.addEventListener('error', (e) => window.__errs.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason)));
  const pad = {
    id: 'Manette de test (STANDARD GAMEPAD)',
    index: 0,
    connected: true,
    mapping: 'standard',
    get axes() {
      return window.__pad.axes;
    },
    get buttons() {
      return Array.from({ length: 17 }, (_, i) => {
        const on = window.__pad.down.some((k) => IDX[k] === i);
        return { pressed: on, touched: on, value: on ? 1 : 0 };
      });
    },
  };
  Object.defineProperty(window.navigator, 'getGamepads', { configurable: true, value: () => (window.__pad.reads++, [pad, null, null, null]) });
}

const focused = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a && a !== document.body ? `${a.tagName.toLowerCase()}${a.dataset.btn ? `[${a.dataset.btn}]` : ''}${a.dataset.place ? `[${a.dataset.place}]` : ''}${a.dataset.floor ? `[floor ${a.dataset.floor}]` : ''} ${(a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 24)}` : '';
  });

/**
 * Appuie puis relâche un bouton. La page lit la manette une fois par image :
 * on attend qu’elle ait vu l’appui puis le relâchement (sur une machine lente,
 * une image peut durer plus qu’un appui bref).
 */
async function tap(page, key) {
  const seen = async (n) => {
    try {
      await page.waitForFunction((m) => window.__pad.reads >= m, n, { polling: 10, timeout: 20000 });
    } catch (e) {
      // la page ne lit plus la manette : dire ce qu’elle fait (diagnostic CI)
      const d = await page.evaluate(async () => {
        const raf = await new Promise((r) => {
          let n = 0;
          const t0 = performance.now();
          const f = () => (++n < 5 ? requestAnimationFrame(f) : r(performance.now() - t0));
          requestAnimationFrame(f);
          setTimeout(() => r(-1), 3000);
        });
        const a = window.__kevlanterne.app;
        const pt0 = a.s?.stats.playTime ?? -1;
        const rd0 = window.__pad.reads;
        const fr0 = a.framesRendered;
        await new Promise((r) => setTimeout(r, 500));
        const pt1 = a.s?.stats.playTime ?? -1;
        const rd1 = window.__pad.reads;
        const fr1 = a.framesRendered;
        let lightErr = 'aucune';
        try {
          a.view.setLight(0.5, false);
          a.adapt.frame(16, a.settings.quality, a.view.quality.name, false);
        } catch (err) {
          lightErr = String(err?.stack ?? err).slice(0, 400);
        }
        let frameErr = 'aucune';
        try {
          a.view.frame(0.016);
        } catch (err) {
          frameErr = String(err?.stack ?? err).slice(0, 400);
        }
        let tickErr = 'aucune';
        try {
          a.input.tick(0.016, true);
        } catch (err) {
          tickErr = String(err?.stack ?? err).slice(0, 400);
        }
        const rd2 = window.__pad.reads;
        return { onerror: window.__errs, quality: a.view?.quality.name, reads500: rd1 - rd0, frames500: fr1 - fr0, readsByTick: rd2 - rd1, lightErr, playTime: [pt0, pt1], frameErr, tickErr, reads: window.__pad.reads, screen: a.screen, hidden: document.hidden, frames: a.framesRendered, raf5ms: raf, view: !!a.view, animating: a.view?.animating };
      });
      throw new Error(`manette non lue après « ${key} » : ${JSON.stringify(d)} ; erreurs : ${(page.__errors ?? []).slice(0, 5).join(' | ')} ; ${e.message}`);
    }
  };
  const r0 = await page.evaluate((k) => ((window.__pad.down = [k]), window.__pad.reads), key);
  await seen(r0 + 2);
  const r1 = await page.evaluate(() => ((window.__pad.down = []), window.__pad.reads));
  await seen(r1 + 2);
  await page.waitForTimeout(30);
}

/**
 * Croix vers `sel`, comme un joueur : on pousse dans la direction de la cible
 * à l’écran, jusqu’à ce qu’elle ait le focus.
 */
async function padTo(page, sel, max = 40) {
  for (let i = 0; i < max; i++) {
    const dir = await page.evaluate((s) => {
      const t = document.querySelector(s);
      const a = document.activeElement;
      if (!t) return 'none';
      if (a === t) return 'ok';
      if (!a || a === document.body) return 'down';
      const r = t.getBoundingClientRect();
      const q = a.getBoundingClientRect();
      const dx = r.left + r.width / 2 - (q.left + q.width / 2);
      const dy = r.top + r.height / 2 - (q.top + q.height / 2);
      if (Math.abs(dy) > Math.abs(dx) || Math.abs(dx) < Math.min(r.width, q.width) / 2) return dy < 0 ? 'up' : 'down';
      return dx < 0 ? 'left' : 'right';
    }, sel);
    if (dir === 'ok') return true;
    await tap(page, dir === 'none' ? 'down' : dir);
  }
  return page.evaluate((s) => !!document.activeElement?.matches(s), sel);
}

export async function manette(browser) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 720 } }, fakePad);
  page.__errors = errors;
  await page.goto(BASE);
  await page.waitForSelector('[data-btn=new]');
  await page.waitForTimeout(200);
  check(await padTo(page, '[data-btn=new]'), `manette : la croix atteint « Nouvelle partie » (${await focused(page)})`);
  await tap(page, 'a');
  await page.waitForSelector('[role=dialog] [data-slot="0"]');
  await page.waitForTimeout(80);
  for (let i = 0; i < 6; i++) await tap(page, 'down');
  check(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), 'manette : la croix reste dans la fenêtre des emplacements');
  await tap(page, 'b');
  check(!(await page.$('[role=dialog]')) && (await focused(page)).includes('[new]'), `manette : B ferme la fenêtre et rend le focus (${await focused(page)})`);
  await tap(page, 'a');
  await page.waitForSelector('[data-slot="0"]');
  await page.waitForTimeout(80);
  check(await padTo(page, '[data-slot="0"]'), 'manette : emplacement 1 atteint');
  await tap(page, 'a');
  await page.waitForSelector('[data-btn=start]');
  check(await padTo(page, '[data-btn=start]'), `manette : création de la Compagnie parcourue jusqu’à « Descendre » (${await focused(page)})`);
  await tap(page, 'a');
  for (let i = 0; i < 8 && !(await page.$('[data-place=puits]')); i++) {
    await page.waitForTimeout(150);
    await tap(page, 'a');
  }
  await page.waitForSelector('[data-place=puits]');
  check((await screen(page)) === 'town', 'manette : prologue passé avec A, arrivée à Morne');

  // Morne : achat à l’apothicaire avec la croix et A, fermeture avec B
  check(await padTo(page, '[data-place=apothicaire]'), `manette : la croix atteint les lieux de Morne (${await focused(page)})`);
  await tap(page, 'a');
  await page.waitForSelector('[data-buy=soin]');
  const soin = (await state(page)).consumables.soin;
  check(await padTo(page, '[data-buy=soin]'), 'manette : la croix atteint le bouton d’achat');
  await tap(page, 'a');
  check((await state(page)).consumables.soin === soin + 1, 'manette : A achète une fiole');

  // Start : pause ; options réglées à la croix ; B referme une fenêtre à la fois
  await tap(page, 'start');
  await page.waitForSelector('.overlay [role=dialog]');
  // le bouton n’a pas d’attribut à lui : le test le marque d’après son texte
  await page.evaluate(() => [...document.querySelectorAll('.overlay .btn')].find((b) => b.textContent.trim() === 'Options')?.setAttribute('data-e2e', 'options'));
  check(await padTo(page, '[data-e2e=options]'), 'manette : Start ouvre le menu, la croix atteint Options');
  await tap(page, 'a');
  await page.waitForSelector('.opts input[type=range]');
  check(await padTo(page, '.opts input[type=range]'), 'manette : la croix atteint un curseur de volume');
  const v0 = await page.evaluate(() => Number(document.activeElement.value));
  await tap(page, v0 > 0 ? 'left' : 'right');
  const v1 = await page.evaluate(() => Number(document.activeElement.value));
  check(v1 !== v0, `manette : gauche/droite règlent le curseur (${v0} → ${v1})`);
  await tap(page, 'b');
  check((await page.$$('.overlay')).length === 0, 'manette : B ferme les options (le menu s’était effacé devant elles)');
  await tap(page, 'start');
  check((await page.$$('.overlay')).length === 1, 'manette : Start rouvre le menu');
  await tap(page, 'b');
  check((await page.$$('.overlay')).length === 0, 'manette : B ferme le menu');

  // descente
  check(await padTo(page, '[data-place=puits]'), 'manette : le Puits atteint');
  await tap(page, 'a');
  check(await padTo(page, '[data-floor="1"]'), `manette : « Descendre » atteint (${await focused(page)})`);
  await tap(page, 'a');
  await page.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon');
  await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelectorAll('.overlay').forEach((o) => o.remove()));
  await page.waitForTimeout(100);

  // exploration : tourner et avancer à la croix
  const dir0 = (await state(page)).location.dir;
  await tap(page, 'right');
  await page.waitForTimeout(350);
  const dir1 = (await state(page)).location.dir;
  check(dir1 !== dir0, `manette : droite fait tourner l’équipe (${dir0} → ${dir1})`);
  const moved = async () => {
    const s0 = (await state(page)).location;
    for (let t = 0; t < 4; t++) {
      await tap(page, 'up');
      await page.waitForTimeout(350);
      const s1 = (await state(page)).location;
      if (s1.x !== s0.x || s1.y !== s0.y) return true;
      await tap(page, 'right');
      await page.waitForTimeout(350);
    }
    return false;
  };
  check(await moved(), 'manette : haut fait avancer l’équipe');
  await page.evaluate(() => document.querySelectorAll('.overlay').forEach((o) => o.remove()));
  await tap(page, 'y');
  await page.waitForTimeout(100);
  check(!!(await page.$('.map-canvas')), 'manette : Y ouvre la carte');
  await tap(page, 'y');
  await page.waitForTimeout(100);
  check(!(await page.$('.map-canvas')), 'manette : Y referme la carte');

  // combat : A valide ordres et cibles
  await page.evaluate(() => {
    const a = window.__kevlanterne.app;
    a.queue = [{ t: 'battle', req: { foes: [{ id: 'rat' }], ambush: null } }];
    a.flush();
  });
  await page.waitForFunction(() => window.__kevlanterne.screen() === 'battle');
  await page.waitForSelector('.cmd .grid .btn');
  let orders = 0;
  for (let i = 0; i < 200 && !(await page.$('[data-btn=results-ok]')); i++) {
    const ready = await page.evaluate(() => !!document.activeElement?.closest('.cmd, .foe-tag, .hero'));
    if (!ready) {
      await page.waitForTimeout(150);
      continue;
    }
    await tap(page, 'a');
    orders++;
  }
  await page.waitForSelector('[data-btn=results-ok]', { timeout: 60000 });
  check(orders > 0, `manette : combat mené au bouton A (${orders} ordres et cibles)`);
  await tap(page, 'a');
  await page.waitForTimeout(150);
  check(!(await page.$('[data-btn=results-ok]')) && (await screen(page)) === 'dungeon', 'manette : A ferme la victoire, retour au donjon');
  check(errors.length === 0, `manette : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}
