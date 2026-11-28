/**
 * Régression visuelle des écrans d’interface (titre, création, Morne, menu,
 * mobile). Chaque capture est réduite à une grille de 64 × 36 cases de couleur
 * moyenne et comparée à la référence de e2e/ref/ : le lissage des polices
 * d’une machine à l’autre ne compte pas, un panneau déplacé, une couleur ou
 * un texte qui disparaît, si. La vue 3D (particules aléatoires) n’est pas
 * comparée ici : elle est mesurée par checks.mjs.
 *
 * E2E_UPDATE_REF=1 réécrit les références (après un changement voulu).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { BASE, check, createGame, newPage, OUT } from './lib.mjs';

const REF = new URL('./ref/', import.meta.url).pathname;
const W = 64;
const H = 36;
/**
 * Écart moyen toléré (0–255) et part maximale de cases très différentes.
 * Le lissage des polices du runner GitHub donne jusqu’à ≈ 1 d’écart moyen et
 * 0 % de cases différentes ; une vraie régression dépasse 2 % de cases.
 */
const MAX_MEAN = 2.5;
const MAX_BAD_SHARE = 0.005;
const BAD_CELL = 24;

/** Partie toujours identique : la graine vient de Date.now() et Math.random(). */
const FIXED_SEED = () => {
  let x = 12345;
  Math.random = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  Date.now = () => 1767225600000;
};

const FREEZE = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';

/** Grille de couleurs moyennes d’une image PNG, calculée dans la page. */
const grid = (page, png) =>
  page.evaluate(
    async ([data, w, h]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, w, h);
      return Array.from(g.getImageData(0, 0, w, h).data);
    },
    [png.toString('base64'), W, H],
  );

function compare(a, b) {
  let sum = 0;
  let bad = 0;
  const cells = W * H;
  for (let i = 0; i < cells; i++) {
    const d = (Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2])) / 3;
    sum += d;
    if (d > BAD_CELL) bad++;
  }
  return { mean: sum / cells, badShare: bad / cells };
}

async function snap(page, name) {
  await page.addStyleTag({ content: FREEZE });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const png = await page.screenshot({ type: 'png' });
  writeFileSync(OUT + `visuel-${name}.png`, png);
  const ref = REF + `${name}.png`;
  if (process.env.E2E_UPDATE_REF || !existsSync(ref)) {
    // en CI, une référence manquante est une erreur (sinon tout passerait sans rien comparer)
    if (process.env.CI && !process.env.E2E_UPDATE_REF) return check(false, `visuel « ${name} » : référence absente (e2e/ref/${name}.png)`);
    writeFileSync(ref, png);
    return check(true, `visuel « ${name} » : référence enregistrée`);
  }
  const [cur, exp] = await Promise.all([grid(page, png), grid(page, readFileSync(ref))]);
  const r = compare(cur, exp);
  check(
    r.mean <= MAX_MEAN && r.badShare <= MAX_BAD_SHARE,
    `visuel « ${name} » conforme à la référence (écart moyen ${r.mean.toFixed(2)}, ${(r.badShare * 100).toFixed(1)} % de zones différentes)`,
  );
}

export async function visual(browser) {
  mkdirSync(REF, { recursive: true });
  const desk = await newPage(browser, { viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' }, FIXED_SEED);
  const p = desk.page;
  await p.goto(BASE);
  await p.waitForSelector('[data-btn=new]');
  await snap(p, 'titre');
  await p.click('[data-btn=new]');
  await p.click('[data-slot="0"]');
  await p.waitForSelector('[data-btn=start]');
  await snap(p, 'creation');
  await createGame(p);
  await snap(p, 'morne');
  await p.click('[data-place=forge]');
  await snap(p, 'forge');
  await p.keyboard.press('Escape');
  await p.waitForSelector('.overlay');
  await snap(p, 'menu');
  check(desk.errors.length === 0, `visuel (bureau) : aucune erreur JavaScript${desk.errors.length ? ' : ' + desk.errors.slice(0, 3).join(' | ') : ''}`);
  await desk.ctx.close();

  const mob = await newPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }, FIXED_SEED);
  await createGame(mob.page);
  await snap(mob.page, 'morne-mobile');
  check(mob.errors.length === 0, `visuel (mobile) : aucune erreur JavaScript${mob.errors.length ? ' : ' + mob.errors.slice(0, 3).join(' | ') : ''}`);
  await mob.ctx.close();
}
