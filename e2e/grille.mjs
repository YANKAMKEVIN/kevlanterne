/**
 * Grille top 10 des jeux mobiles, mesurée sur un téléphone debout (412 × 915, puis 360 × 640) :
 * un seul gros bouton d’action sous le pouce, au plus 2 touchers avant de jouer, premier pas guidé
 * par une main fantôme (touchée « à travers ») en moins de 10 s, main disparue ensuite et pour de
 * bon, textes à 4,5:1, cibles d’au moins 44 px, carte de victoire en cascade.
 *
 * Avant chaque mesure, toucher ou capture, on attend que l’écran soit stable (animations d’entrée
 * finies, boutons immobiles) : la CI est bien plus lente qu’un poste de développement.
 *
 * E2E_ONLY=grille : seulement ce parcours.
 */
import { BASE, check, newPage, OUT, screen, state } from './lib.mjs';

const PHONE = { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: 'no-preference' };

/** Attend qu’un élément soit visible, ses animations finies (hors boucles infinies) et sa position figée. */
async function stable(page, sel, timeout = 20000) {
  await page.waitForSelector(sel, { state: 'visible', timeout });
  await page.waitForFunction(
    (s) => {
      const el = document.querySelector(s);
      if (!el) return false;
      const running = document.getAnimations().some((a) => {
        const t = a.effect?.getTiming?.();
        const target = a.effect?.target;
        return a.playState === 'running' && t && t.iterations !== Infinity && target instanceof Element && (target === el || target.contains(el) || el.contains(target));
      });
      if (running) return false;
      const r = el.getBoundingClientRect();
      const key = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`;
      const w = (window.__stable ??= {});
      const prev = w[s];
      w[s] = { key, n: prev?.key === key ? prev.n + 1 : 0 };
      return w[s].n >= 3;
    },
    sel,
    { timeout, polling: 120 },
  );
}

/** Cibles touchables visibles de moins de 44 × 44 px. */
const smallTargets = (page, scope = '#ui') =>
  page.evaluate(
    (sc) =>
      [...document.querySelectorAll(`${sc} button, ${sc} [role=button], ${sc} input, ${sc} select, ${sc} a[href]`)]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          const cs = getComputedStyle(e);
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && (r.width < 44 || r.height < 44);
        })
        .map((e) => `${(e.textContent || e.getAttribute('aria-label') || e.className).trim().slice(0, 24)} (${Math.round(e.getBoundingClientRect().width)} × ${Math.round(e.getBoundingClientRect().height)})`),
    scope,
  );

/**
 * Contraste de chaque texte visible : couleur du texte (opacités composées) contre la moyenne
 * des pixels de son fond, capturés textes masqués. Un texte à contour sombre épais se mesure
 * contre son contour (chiffres blancs des barres de vie).
 */
async function lowContrast(page) {
  const items = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('#ui *')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) continue;
      // texte rogné ou recouvert (liste qui défile) : on ne mesure que ce qui se voit
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) continue;
      let op = 1;
      for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
      if (op < 0.05) continue;
      const stroke = parseFloat(cs.webkitTextStrokeWidth) >= 2 ? cs.webkitTextStrokeColor : null;
      out.push({ t: el.textContent.trim().slice(0, 28), c: cs.color, op, stroke, r: [r.x, r.y, r.width, r.height] });
    }
    return out;
  });
  const hide = await page.addStyleTag({ content: '#ui *{color:transparent!important;text-shadow:none!important;-webkit-text-stroke:0!important}' });
  const png = await page.screenshot();
  await hide.evaluate((n) => n.remove());
  return page.evaluate(
    async ([b64, list]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const k = img.width / innerWidth;
      const rgb = (css) => css.match(/[\d.]+/g).map(Number);
      const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const L = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
      const ratio = (a, b) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
      const bad = [];
      for (const it of list) {
        const [x, y, w, h] = it.r.map((v) => Math.round(v * k));
        const d = g.getImageData(x, y, Math.max(1, w), Math.max(1, h)).data;
        const bg = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) bg[j] += d[i + j] / (d.length / 4);
        const m = rgb(it.c);
        const a = (m[3] ?? 1) * it.op;
        const fg = [0, 1, 2].map((j) => m[j] * a + bg[j] * (1 - a));
        const r = ratio(fg, it.stroke ? rgb(it.stroke) : bg);
        if (r < 4.5) bad.push(`« ${it.t} » ${r.toFixed(2)}:1`);
      }
      return bad;
    },
    [png.toString('base64'), items],
  );
}

const centreOf = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

async function phone(browser) {
  const { ctx, page, errors } = await newPage(browser, PHONE);
  const t0 = Date.now();
  await page.goto(BASE);
  await stable(page, '.title-screen .cta');
  await page.evaluate(() => document.fonts.ready);
  const tTitle = (Date.now() - t0) / 1000;
  const H = 915;

  // Accueil : un seul gros bouton d’action, sous le pouce.
  const cta = await page.locator('.title-screen .cta').boundingBox();
  const centre = (cta.y + cta.height / 2) / H;
  check(cta.width >= 240 && cta.height >= 52, `grille : bouton « Jouer » de ${Math.round(cta.width)} × ${Math.round(cta.height)} px (au moins 240 × 52)`);
  check(centre >= 0.72 && centre <= 0.79, `grille : bouton « Jouer » centré à ${(centre * 100).toFixed(1)} % de la hauteur (entre 72 et 79 %)`);
  check((await page.locator('.title-screen .btn.primary').count()) === 1, 'grille : une seule couleur d’action à l’accueil');
  const lowTitle = await lowContrast(page);
  check(lowTitle.length === 0, `grille : textes de l’accueil à 4,5:1 au moins${lowTitle.length ? ' : ' + lowTitle.join(', ') : ''}`);
  const smallTitle = await smallTargets(page);
  check(smallTitle.length === 0, `grille : cibles de l’accueil d’au moins 44 px${smallTitle.length ? ' : ' + smallTitle.join(', ') : ''}`);
  await page.screenshot({ path: OUT + 'grille-accueil.png' });

  // Un toucher, et l’on est dans le Puits : la main montre la commande à toucher.
  let taps = 0;
  await page.tap('.title-screen .cta');
  taps++;
  await page.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon', null, { timeout: 15000 });
  const tDungeon = (Date.now() - t0) / 1000;
  await stable(page, '.dpad .guide-target');
  console.log(`      (Puits affiché à ${tDungeon.toFixed(1)} s, main stable à ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  check(taps <= 2, `grille : ${taps} toucher(s) entre l’accueil et le premier geste (2 au plus)`);
  const hand = page.locator('.guide-hand');
  check(await hand.isVisible(), 'grille : main fantôme visible au premier passage dans le Puits');
  check((await hand.evaluate((e) => getComputedStyle(e).pointerEvents)) === 'none', 'grille : la main ne prend aucun toucher');
  check(await page.evaluate(() => [...document.querySelectorAll('.hud > :not(.dpad):not(.guide-veil)')].every((e) => getComputedStyle(e).filter.includes('brightness'))), 'grille : le reste de l’interface est assombri');

  // Toucher « à travers » la main, sur le bout du doigt : la commande répond.
  // (la capture de la main est prise sur le petit téléphone : ici, on mesure le temps du joueur)
  let tGesture = 0;
  for (let i = 0; i < 3 && (await state(page)).stats.steps === 0; i++) {
    const hb = await hand.boundingBox();
    const tip = { x: hb.x + hb.width / 2, y: hb.y + hb.height - 6 };
    const hitsTarget = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.guide-target'), tip);
    check(hitsTarget, 'grille : sous le bout du doigt, c’est la commande éclairée qui reçoit le toucher');
    tGesture ||= (Date.now() - t0) / 1000;
    await page.touchscreen.tap(tip.x, tip.y);
    await page.waitForFunction(() => window.__kevlanterne.state().stats.steps > 0 || !document.querySelector('.guide-target[data-act=turnR]'), null, { timeout: 8000 }).catch(() => {});
    if ((await state(page)).stats.steps === 0) await stable(page, '.dpad .guide-target').catch(() => {});
  }
  const s1 = await state(page);
  const elapsed = tGesture;
  check(s1.stats.steps > 0, 'grille : premier pas fait en touchant sous la main');
  check(tTitle < 4, `grille : accueil jouable ${tTitle.toFixed(1)} s après l’ouverture (moins de 4 s)`);
  check(elapsed > 0 && elapsed < 10, `grille : premier geste ${elapsed.toFixed(1)} s après l’ouverture (moins de 10 s)`);
  await page.waitForFunction(() => !document.querySelector('.guide-hand, .guide-veil, .guide-hint'), null, { timeout: 5000 }).catch(() => {});
  check((await hand.count()) === 0 && !(await page.$('.hud.guiding')), 'grille : la main et le voile disparaissent après le premier pas');
  check(s1.flags.guide === true, 'grille : premier pas retenu dans la partie');

  // Interface du Puits sans guidage : contrastes et cibles.
  if ((await screen(page)) === 'dungeon') {
    await page.evaluate(() => document.querySelectorAll('.overlay [data-btn=note-ok], .overlay [data-btn=chest-ok]').forEach((b) => b.click()));
    await stable(page, '.dpad [data-act=fwd]');
    await page.waitForFunction(() => !document.querySelector('.banner'), null, { timeout: 10000 }).catch(() => {});
    const low = await lowContrast(page);
    check(low.length === 0, `grille : textes du Puits à 4,5:1 au moins${low.length ? ' : ' + low.join(', ') : ''}`);
    const small = await smallTargets(page);
    check(small.length === 0, `grille : cibles du Puits d’au moins 44 px${small.length ? ' : ' + small.join(', ') : ''}`);
  }

  // Combat puis carte de victoire : cibles du combat, éléments en file toutes les 0,3 s.
  await page.evaluate(() => {
    const a = window.__kevlanterne.app;
    document.querySelectorAll('.overlay').forEach((o) => o.remove());
    if (a.screen !== 'dungeon') window.__kevlanterne.warp(1);
    a.queue = [{ t: 'battle', req: { foes: [{ id: 'rat' }], ambush: null } }];
    a.flush();
  });
  await stable(page, '.cmd [data-auto]');
  const smallFight = await smallTargets(page);
  check(smallFight.length === 0, `grille : cibles du combat d’au moins 44 px${smallFight.length ? ' : ' + smallFight.join(', ') : ''}`);
  await page.tap('.cmd [data-auto]');
  await page.waitForSelector('[data-btn=results-ok]', { timeout: 60000 });
  await stable(page, '[data-btn=results-ok]');
  const card = await page.evaluate(() => {
    const items = [...document.querySelectorAll('.overlay .cascade')];
    return {
      title: document.querySelector('.overlay h2')?.textContent ?? '',
      delays: items.map((e) => getComputedStyle(e).animationDelay),
      lead: document.querySelector('[data-praise=lead]')?.textContent ?? '',
      nextIsLast: items.at(-2)?.matches('[data-praise=next]') ?? false,
    };
  });
  check(card.title.length > 0 && /vaincu/.test(card.lead), `grille : victoire « ${card.title} », phrase « ${card.lead} »`);
  check(card.delays.every((d, i) => Math.abs(parseFloat(d) - i * 0.3) < 0.01), `grille : éléments de la victoire en file toutes les 0,3 s (${card.delays.join(', ')})`);
  check(card.nextIsLast, 'grille : la prochaine récompense arrive en dernier');
  const lowCard = await lowContrast(page);
  check(lowCard.length === 0, `grille : textes de la victoire à 4,5:1 au moins${lowCard.length ? ' : ' + lowCard.join(', ') : ''}`);
  await page.screenshot({ path: OUT + 'grille-victoire.png' });
  await page.tap('[data-btn=results-ok]');

  // Retour à l’accueil : « Continuer » remplace « Jouer », et la main ne revient pas.
  await page.reload();
  await stable(page, '.title-screen .cta');
  check((await page.locator('.title-screen .cta').getAttribute('data-btn')) === 'continue', 'grille : partie en cours, le bouton d’action devient « Continuer »');
  await page.tap('.title-screen .cta');
  await page.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon', null, { timeout: 15000 });
  await stable(page, '.dpad [data-act=fwd]');
  check(!(await page.$('.guide-hand')), 'grille : la main ne revient pas une fois le premier pas fait');
  check(errors.length === 0, `grille : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

/** Petit téléphone : le bouton reste sous le pouce, rien ne déborde, mouvement réduit respecté. */
async function smallPhone(browser) {
  const { ctx, page, errors } = await newPage(browser, { ...PHONE, viewport: { width: 360, height: 640 }, reducedMotion: 'reduce' });
  await page.goto(BASE);
  await stable(page, '.title-screen .cta');
  const cta = await page.locator('.title-screen .cta').boundingBox();
  const centre = (cta.y + cta.height / 2) / 640;
  check(cta.width >= 240 && cta.height >= 52 && centre >= 0.72 && centre <= 0.79, `grille 360 × 640 : bouton d’action ${Math.round(cta.width)} × ${Math.round(cta.height)} px à ${(centre * 100).toFixed(1)} %`);
  const all = await page.evaluate(() => [...document.querySelectorAll('.title-screen button')].every((b) => b.getBoundingClientRect().bottom <= innerHeight && b.getBoundingClientRect().right <= innerWidth));
  check(all && (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)), 'grille 360 × 640 : tous les boutons de l’accueil dans l’écran, sans défilement');
  await page.screenshot({ path: OUT + 'grille-accueil-360.png' });
  await page.tap('.title-screen .cta');
  await page.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon', null, { timeout: 15000 });
  await stable(page, '.dpad .guide-target');
  check((await page.locator('.guide-hand').evaluate((e) => getComputedStyle(e).animationName)) === 'none', 'grille : mouvement réduit, la main ne s’agite pas');
  const hint = await page.locator('.guide-hint').boundingBox();
  check(hint && hint.x >= 0 && hint.y >= 0, 'grille 360 × 640 : la consigne de la main tient dans l’écran');
  const small = await smallTargets(page);
  check(small.length === 0, `grille 360 × 640 : cibles du Puits d’au moins 44 px${small.length ? ' : ' + small.join(', ') : ''}`);
  await page.screenshot({ path: OUT + 'grille-main-360.png' });
  check(errors.length === 0, `grille 360 × 640 : aucune erreur JavaScript${errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}

export async function grille(browser) {
  await phone(browser);
  await smallPhone(browser);
}
