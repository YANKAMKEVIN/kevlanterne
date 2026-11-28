/**
 * Parcours de bout en bout dans un vrai navigateur (build de production) :
 * création d'équipe, ville, descente, déplacements, combat, sauvegarde et
 * rechargement, partie complète jouée par le bot, Abîme, et version mobile.
 * Captures dans e2e/out/.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = Number(process.env.E2E_PORT) || 4173;
const BASE = `http://localhost:${PORT}/`;
const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
const stop = () => server.kill('SIGTERM');
process.on('exit', stop);

async function waitServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return;
    } catch {
      /* pas encore prêt */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Serveur de prévisualisation injoignable');
}

let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) failures++;
};

async function newPage(browser, opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  return { ctx, page, errors };
}

const screen = (page) => page.evaluate(() => window.__kevlanterne.screen());
const state = (page) => page.evaluate(() => window.__kevlanterne.state());

async function createGame(page) {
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
async function finishBattle(page) {
  await page.click('.cmd .btn:has-text("Tout auto")');
  await page.waitForSelector('[data-btn=results-ok]', { timeout: 60000 });
  await page.click('[data-btn=results-ok]');
}

async function desktop(browser) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1600, height: 900 } });
  await createGame(page);
  check((await screen(page)) === 'town', 'arrivée à Morne après le prologue');
  const s0 = await state(page);
  check(s0.party.length === 4 && s0.party.some((h) => h.cls === 'rodeuse'), 'équipe créée avec la classe choisie');
  await page.screenshot({ path: OUT + 'ville.png' });

  await page.click('[data-place=apothicaire]');
  const before = (await state(page)).consumables.soin;
  await page.click('[data-buy=soin]');
  check((await state(page)).consumables.soin === before + 1, 'achat d’une fiole à l’Alambic');

  await page.click('[data-place=puits]');
  await page.click('[data-floor="1"]');
  await page.waitForTimeout(800);
  check((await screen(page)) === 'dungeon', 'descente dans le Puits');
  await page.screenshot({ path: OUT + 'donjon.png' });

  // déplacements au clavier : on avance, on pivote quand ça bloque
  let battles = 0;
  for (let i = 0; i < 80 && battles < 2; i++) {
    for (const sel of ['.overlay [data-btn=note-ok]', '.overlay [data-btn=chest-ok]']) if (await page.$(sel)) await page.click(sel);
    if (await page.$('.overlay header .x')) await page.click('.overlay header .x');
    const sc = await screen(page);
    if (sc === 'battle') {
      battles++;
      await page.waitForTimeout(600);
      if (battles === 1) await page.screenshot({ path: OUT + 'combat.png' });
      await finishBattle(page);
      await page.waitForTimeout(300);
      continue;
    }
    if (sc !== 'dungeon') break;
    const st = await state(page);
    await page.keyboard.press('KeyW');
    await page.waitForTimeout(240);
    const st2 = await state(page);
    if (st2.location.x === st.location.x && st2.location.y === st.location.y) {
      await page.keyboard.press(i % 3 ? 'KeyE' : 'KeyQ');
      await page.waitForTimeout(220);
    }
  }
  const s1 = await state(page);
  check(s1.stats.steps > 5, `l’équipe a marché (${s1.stats.steps} pas)`);
  if (!battles) {
    // pas de rencontre au hasard : on en force une pour tester l’écran de combat
    if ((await screen(page)) === 'town') {
      await page.click('[data-place=puits]');
      await page.click('[data-floor="1"]');
      await page.waitForTimeout(800);
    }
    await page.evaluate(() => {
      document.querySelectorAll('.overlay').forEach((o) => o.remove());
      const a = window.__kevlanterne.app;
      a.queue = [{ t: 'battle', req: { foes: [{ id: 'rat' }, { id: 'crabe' }], ambush: null } }];
      a.flush();
    });
    await page.waitForTimeout(900);
    await page.screenshot({ path: OUT + 'combat.png' });
    await finishBattle(page);
    battles++;
  }
  check(battles > 0, `combat joué jusqu’au bout (${battles})`);
  check((await state(page)).stats.battles >= battles, 'combats comptés');

  await page.keyboard.press('KeyM');
  await page.waitForTimeout(300);
  check(!!(await page.$('.map-canvas')), 'carte de l’étage');
  await page.screenshot({ path: OUT + 'carte.png' });
  await page.keyboard.press('KeyM');
  await page.keyboard.press('KeyI');
  await page.waitForTimeout(300);
  check(!!(await page.$('.sheet')), 'fiche d’équipe');
  await page.screenshot({ path: OUT + 'equipe.png' });
  await page.keyboard.press('Escape');

  // sauvegarde puis rechargement
  const steps = (await state(page)).stats.steps;
  await page.keyboard.press('Escape');
  await page.click('.overlay .btn:has-text("Sauvegarder et quitter")');
  await page.reload();
  await page.waitForSelector('[data-btn=continue]');
  await page.click('[data-btn=continue]');
  await page.waitForTimeout(600);
  check((await state(page)).stats.steps === steps, 'la partie rechargée reprend au même point');

  // partie complète par le bot, branché sur l’application réelle
  const rep = await page.evaluate(() => window.__kevlanterne.app.debugBot({ maxActions: 150000 }));
  check(rep.finished && (await state(page)).ended, `partie terminée par le bot (${rep.steps} pas, ${rep.battles} combats, niveaux ${rep.levels.join('/')})`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + 'fin.png' });
  // l’Abîme s’ouvre au monte-charge
  if ((await screen(page)) !== 'town') await page.evaluate(() => window.__kevlanterne.app.goTown([]));
  await page.click('[data-place=puits]');
  const abyss = await page.$('[data-floor="101"]');
  check(!!abyss, 'l’Abîme est proposé au monte-charge');
  if (abyss) {
    await abyss.click();
    await page.waitForTimeout(900);
    check((await state(page)).location.floor > 100, 'descente dans l’Abîme');
    await page.screenshot({ path: OUT + 'abime.png' });
  }
  check(errors.length === 0, `aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

async function mobile(browser) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await createGame(page);
  const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check(await noScroll(), 'mobile : ville sans défilement horizontal');
  await page.screenshot({ path: OUT + 'mobile-ville.png' });
  await page.tap('[data-floor="1"]');
  await page.waitForTimeout(800);
  const x0 = (await state(page)).location;
  for (let i = 0; i < 4; i++) {
    await page.tap('.dpad [data-act=turnR]');
    await page.waitForTimeout(220);
    await page.tap('.dpad [data-act=fwd]');
    await page.waitForTimeout(240);
  }
  const x1 = (await state(page)).location;
  check(x0.dir !== x1.dir || x0.x !== x1.x || x0.y !== x1.y, 'mobile : pavé tactile fonctionnel');
  check(await noScroll(), 'mobile : donjon sans défilement horizontal');
  await page.screenshot({ path: OUT + 'mobile-donjon.png' });
  if ((await screen(page)) !== 'battle') {
    await page.evaluate(() => {
      const a = window.__kevlanterne.app;
      document.querySelectorAll('.overlay').forEach((o) => o.remove());
      a.queue = [{ t: 'battle', req: { foes: [{ id: 'larve' }, { id: 'chiroptere' }], ambush: null } }];
      a.flush();
    });
    await page.waitForTimeout(900);
  }
  await page.screenshot({ path: OUT + 'mobile-combat.png' });
  await finishBattle(page);
  check(errors.length === 0, `mobile : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

try {
  await waitServer();
  const browser = await chromium.launch();
  await desktop(browser);
  await mobile(browser);
  await browser.close();
} catch (e) {
  console.error(e);
  failures++;
} finally {
  stop();
}
console.log(failures ? `\n${failures} échec(s)` : '\nParcours de bout en bout : tout est vert.');
process.exit(failures ? 1 : 0);
