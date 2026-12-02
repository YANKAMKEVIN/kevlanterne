/**
 * Parcours de bout en bout dans un vrai navigateur (build de production) :
 * création d'équipe, ville, descente, déplacements, combat, sauvegarde et
 * rechargement, partie complète jouée par le bot, Abîme, et version mobile.
 * Captures dans e2e/out/.
 */
import { chromium } from 'playwright';
import { checks } from './checks.mjs';
import { check, createGame, fail, failureCount, finishBattle, LAUNCH, newPage, OUT, screen, startServer, state, waitServer } from './lib.mjs';

const stop = startServer();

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

  // déplacements au clavier : on avance, on pivote quand ça bloque.
  // Avant chaque touche, on attend que la vue soit au repos : une touche
  // pressée pendant l’animation du pas précédent est ignorée par le jeu, et
  // sur un runner lent une attente fixe ne suffit pas (le test croyait alors
  // à un mur, pivotait et finissait par remonter l’escalier vers Morne).
  const idle = () =>
    page.waitForFunction(
      () => {
        const a = window.__kevlanterne.app;
        // une fenêtre (coffre, note) compte comme « au repos » : la boucle la ferme
        return a.screen !== 'dungeon' || (!a.view?.animating && (!!document.querySelector('.overlay') || !a.blocked()));
      },
      null,
      { timeout: 10000 },
    );
  let battles = 0;
  let climbs = 0;
  for (let i = 0; i < 80 && (battles < 2 || (await state(page)).stats.steps < 6); i++) {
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
    if (sc === 'town' && climbs < 3) {
      // l’escalier du haut ramène légitimement à Morne : on redescend
      climbs++;
      await page.click('[data-place=puits]');
      await page.click('[data-floor="1"]');
      await page.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon');
      continue;
    }
    if (sc !== 'dungeon') break;
    await idle();
    if ((await screen(page)) !== 'dungeon') continue;
    const st = await state(page);
    await page.keyboard.press('KeyW');
    await idle();
    const st2 = await state(page);
    if ((await screen(page)) === 'dungeon' && st2.location.x === st.location.x && st2.location.y === st.location.y) {
      await page.keyboard.press(i % 3 ? 'KeyE' : 'KeyQ');
      await idle();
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
  const browser = await chromium.launch(LAUNCH);
  // E2E_ONLY=checks : seulement les vérifications ciblées (itération locale rapide)
  if (!['checks', 'a11y', 'manette', 'grille', 'affichage'].includes(process.env.E2E_ONLY)) {
    await desktop(browser);
    await mobile(browser);
  }
  await checks(browser);
  await browser.close();
} catch (e) {
  console.error(e);
  fail();
} finally {
  stop();
}
const failures = failureCount();
console.log(failures ? `\n${failures} échec(s)` : '\nParcours de bout en bout : tout est vert.');
process.exit(failures ? 1 : 0);
