/* global innerWidth, innerHeight */
/**
 * Écart 3 du comparatif top 10 : aucun texte ne recouvre un autre, téléphone couché comme debout.
 * Écart 2 : sur un écran tactile, aucune consigne ne parle du clavier.
 * Avant : en 844 × 390, la colonne Carte / Équipe / Fouiller passait sur « Puits de Morne »,
 * et la main du premier pas disait « ou Z, ↑ au clavier » sur un téléphone.
 */
import { BASE, check, newPage, OUT } from './lib.mjs';

/** Textes visibles qui se chevauchent (un élément et son ancêtre ne comptent pas). */
export const chevauchements = (page, tol = 4) =>
  page.evaluate((t) => {
    const vis = [];
    for (const el of document.querySelectorAll('body *')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      let op = 1;
      for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
      if (op < 0.05) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) continue;
      vis.push({ el, r, t: el.textContent.trim().slice(0, 30) });
    }
    const out = [];
    for (let i = 0; i < vis.length; i++)
      for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i], b = vis[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > t && h > t) out.push(`« ${a.t} » sur « ${b.t} »`);
      }
    return out;
  }, tol);

export async function affichage(browser) {
  for (const [nom, viewport] of [['couché', { width: 844, height: 390 }], ['debout', { width: 390, height: 844 }]]) {
    const { ctx, page } = await newPage(browser, { viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await page.goto(BASE);
    await page.waitForSelector('.title-screen .cta', { state: 'visible' });
    await page.tap('.title-screen .cta');
    await page.waitForFunction(() => window.__kevlanterne.screen() === 'dungeon', null, { timeout: 15000 });
    await page.waitForSelector('.dpad .guide-target', { state: 'visible' });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: OUT + `affichage-${nom}.png` });
    const dessus = await chevauchements(page);
    check(dessus.length === 0, `affichage ${nom} : aucun texte superposé dans le Puits${dessus.length ? ' : ' + dessus.slice(0, 4).join(', ') : ''}`);
    const clavier = await page.evaluate(() => /clavier/i.test(document.body.innerText));
    check(!clavier, `affichage ${nom} : aucune consigne clavier sur écran tactile`);
    await ctx.close();
  }
}
