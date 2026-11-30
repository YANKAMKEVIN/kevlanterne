/**
 * Accessibilité au clavier et au doigt : une partie menée sans souris (titre,
 * emplacement, prologue, Morne, descente, combat, résultats), fenêtres qui
 * prennent et rendent le focus, Échap qui ne ferme que la fenêtre du dessus,
 * raccourcis qui marchent encore après une fenêtre fermée, cibles tactiles
 * d’au moins 44 px sur téléphone.
 */
import { BASE, check, createGame, newPage, screen, state } from './lib.mjs';

const focused = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a && a !== document.body ? `${a.tagName.toLowerCase()}${a.dataset.btn ? `[${a.dataset.btn}]` : ''}${a.dataset.slot ? `[slot ${a.dataset.slot}]` : ''}${a.dataset.place ? `[${a.dataset.place}]` : ''} ${(a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 30)}` : '';
  });
const inDialog = (page) => page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));

/** Appuie sur Tab jusqu’à ce que `sel` ait le focus (au plus `max` fois). */
async function tabTo(page, sel, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await page.evaluate((s) => document.activeElement?.matches(s), sel)) return true;
    await page.keyboard.press('Tab');
  }
  return page.evaluate((s) => document.activeElement?.matches(s), sel);
}

async function keyboardGame(browser) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 720 } });
  await page.goto(BASE);
  await page.waitForSelector('[data-btn=new]');
  check(await tabTo(page, '[data-btn=new]', 4), `clavier : Tab atteint « Nouvelle partie » sur l’écran titre (${await focused(page)})`);
  await page.keyboard.press('Enter');
  await page.waitForSelector('[role=dialog]');
  await page.waitForTimeout(50);
  check((await focused(page)).includes('slot 0'), `clavier : la fenêtre des emplacements prend le focus (${await focused(page)})`);
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
  check(await inDialog(page), 'clavier : Tab reste piégé dans la fenêtre ouverte');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(50);
  check(!(await page.$('[role=dialog]')) && (await focused(page)).includes('[new]'), `clavier : Échap ferme la fenêtre et rend le focus au bouton d’origine (${await focused(page)})`);
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-slot="0"]');
  await page.waitForTimeout(50);
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-btn=start]');
  check(await tabTo(page, '[data-btn=start]'), 'clavier : création de la Compagnie parcourue au clavier jusqu’à « Descendre »');
  await page.keyboard.press('Enter');
  for (let i = 0; i < 4; i++) {
    await page.waitForSelector('[data-btn=story-next]');
    await page.keyboard.press('Enter');
  }
  await page.waitForSelector('[data-place=puits]');
  check((await screen(page)) === 'town', 'clavier : prologue passé avec Entrée, arrivée à Morne');

  // Morne : Tab parcourt les lieux (avant, Tab ouvrait la carte et ne bougeait pas le focus)
  check(await tabTo(page, '[data-place=apothicaire]'), `clavier : Tab atteint les lieux de Morne (${await focused(page)})`);
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-buy=soin]');
  const soin = (await state(page)).consumables.soin;
  check(await tabTo(page, '[data-buy=soin]'), 'clavier : Tab atteint le bouton d’achat');
  await page.keyboard.press('Space');
  check((await state(page)).consumables.soin === soin + 1, 'clavier : Espace active le bouton (achat d’une fiole)');
  await page.keyboard.press('KeyI');
  await page.waitForSelector('.sheet');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(50);
  check(!(await page.$('.overlay')), 'clavier : la fiche d’équipe (I) se ferme avec Échap');

  // pile de fenêtres : menu puis options, un Échap ne ferme que la dernière
  await page.keyboard.press('Escape');
  await page.waitForSelector('.overlay');
  const optionsBtn = page.locator('.overlay .btn', { hasText: 'Options' });
  await optionsBtn.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  check(!!(await page.$('.opts')), 'clavier : Options ouvertes depuis le menu');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(50);
  check((await page.$$('.overlay')).length === 0, 'clavier : Échap ferme les options sans rien laisser derrière');

  await tabTo(page, '[data-place=puits]');
  await page.keyboard.press('Enter');
  check(await tabTo(page, '[data-floor="1"]'), 'clavier : Tab atteint « Descendre »');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon');
  await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelectorAll('.overlay').forEach((o) => o.remove()));

  // carte : M l’ouvre, Échap la ferme, M doit la rouvrir du premier coup
  await page.keyboard.press('KeyM');
  await page.waitForSelector('.map-canvas');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(150);
  check(!!(await page.$('.map-canvas')), 'clavier : la carte se rouvre avec M après une fermeture par Échap (avant : touche perdue)');
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(100);
  check(!(await page.$('.map-canvas')), 'clavier : M referme la carte');

  // options ouvertes dans le donjon : la qualité change aussitôt (comme l’annonce la fenêtre)
  await page.keyboard.press('Escape');
  await page.waitForSelector('.overlay');
  await page.locator('.overlay .btn', { hasText: 'Options' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.opts select');
  const q0 = await page.evaluate(() => window.__kevlanterne.app.view.quality.name);
  const target = q0 === 'basse' ? 'haute' : 'basse';
  await page.selectOption('.opts select', target);
  await page.waitForTimeout(200);
  const q1 = await page.evaluate(() => window.__kevlanterne.app.view?.quality.name);
  check(q1 === target, `options dans le donjon : qualité appliquée aussitôt (${q0} → ${q1})`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(50);
  check(!(await page.$('.overlay')), 'clavier : Échap referme les options dans le donjon');

  // combat entièrement au clavier : le focus suit les ordres et les cibles
  await page.evaluate(() => {
    const a = window.__kevlanterne.app;
    a.queue = [{ t: 'battle', req: { foes: [{ id: 'rat' }, { id: 'crabe' }], ambush: null } }];
    a.flush();
  });
  await page.waitForFunction(() => window.__kevlanterne.screen() === 'battle');
  await page.waitForSelector('.cmd .grid .btn');
  await page.waitForTimeout(100);
  check(await page.evaluate(() => !!document.activeElement?.closest('.cmd')), `clavier : en combat, le focus est sur les ordres (${await focused(page)})`);
  // Échap dans le menu des objets revient aux ordres
  await page.locator('.cmd .grid .btn', { hasText: 'Objets' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.cmd [data-item]');
  check(await page.evaluate(() => !!document.activeElement?.closest('.cmd')), 'clavier : le menu des objets reçoit le focus');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(50);
  check(!(await page.$('.cmd [data-item]')) && !!(await page.$('.cmd .grid .btn')), 'clavier : Échap quitte le menu des objets et revient aux ordres');
  let rounds = 0;
  for (let i = 0; i < 160 && (await screen(page)) === 'battle'; i++) {
    if (await page.$('[data-btn=results-ok]')) break;
    const where = await page.evaluate(() => (document.activeElement?.closest('.cmd, .foe-tag, .hero') ? 'ok' : 'none'));
    if (where === 'none') {
      await page.waitForTimeout(150);
      continue;
    }
    await page.keyboard.press('Enter');
    rounds++;
    await page.waitForTimeout(120);
  }
  await page.waitForSelector('[data-btn=results-ok]', { timeout: 60000 });
  check(rounds > 0, `clavier : combat mené à la touche Entrée (${rounds} ordres et cibles validés)`);
  check((await focused(page)).includes('results-ok'), `clavier : la fenêtre de victoire a le focus (${await focused(page)})`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  // l’ancien écouteur Entrée de la fenêtre survivait à Échap et refermait plus tard la suivante
  const before = await state(page);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  const after = await state(page);
  check((await screen(page)) === 'dungeon' && after.location.floor === before.location.floor, 'clavier : après Échap sur la victoire, Entrée et Espace ne relancent rien');
  check(errors.length === 0, `clavier : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

/** Toutes les cibles visibles de l’écran font-elles 44 × 44 px au moins ? */
const smallTargets = (page) =>
  page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('button, select, input, [role=button]')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      if (r.width < 43.5 || r.height < 43.5) out.push(`${(el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 16)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return out;
  });

async function touchTargets(browser) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const report = async (name) => {
    const small = await smallTargets(page);
    check(small.length === 0, `doigt : cibles ≥ 44 px — ${name}${small.length ? ' : ' + small.slice(0, 5).join(', ') : ''}`);
  };
  await page.goto(BASE);
  await page.waitForSelector('[data-btn=new]');
  await page.tap('[data-btn=new]');
  await report('emplacements');
  await page.tap('[data-slot="0"]');
  await page.waitForSelector('[data-btn=start]');
  await report('création de la Compagnie');
  await page.close();
  await ctx.close();
  const m = await newPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await createGame(m.page);
  const p = m.page;
  const rep = async (name) => {
    const small = await smallTargets(p);
    check(small.length === 0, `doigt : cibles ≥ 44 px — ${name}${small.length ? ' : ' + small.slice(0, 5).join(', ') : ''}`);
  };
  await rep('Morne');
  await p.tap('[data-place=forge]');
  await rep('forge');
  await p.tap('.town-head .btn.small');
  await p.waitForSelector('.sheet');
  await rep('fiche d’équipe');
  await p.tap('.overlay header .x');
  await p.tap('[data-place=puits]');
  await p.tap('[data-floor="1"]');
  await p.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon');
  await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelectorAll('.overlay').forEach((o) => o.remove()));
  await rep('donjon');
  await p.tap('[data-act=menu]');
  await p.waitForSelector('.overlay');
  await rep('menu');
  check(errors.length === 0 && m.errors.length === 0, `doigt : aucune erreur JavaScript${m.errors.length ? ' : ' + m.errors.slice(0, 3).join(' | ') : ''}`);
  await m.ctx.close();
}

export async function a11y(browser) {
  await keyboardGame(browser);
  await touchTargets(browser);
}
