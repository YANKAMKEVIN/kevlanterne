/**
 * Parcours complet de l'appli Android de Lanterne Noire sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif, choix de
 * l'emplacement et création de l'équipe au doigt, prologue, Morne, descente dans le Puits, pavé
 * tactile, combat, bouton retour (emplacements, création, prologue, pause, combat, titre),
 * arrière-plan (partie enregistrée, pause au retour), paysage, cadence d'images, puis sortie.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import { back, check, diag, finish, homeAndBack, inForeground, launch, measureFps, MIN_FPS, rotate, sh, shot, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const ecran = (page) => page.evaluate(() => window.__kevlanterne.screen());
const position = (page) => page.evaluate(() => { const l = window.__kevlanterne.state().location; return `${l.x},${l.y},${l.dir}`; });

// Prédicats exécutés dans la page : ils ne dépendent que de leur argument.
/** Écran `nom` affiché, sans fenêtre ni récit par-dessus. */
const auCalme = (nom) => window.__kevlanterne.screen() === nom && !document.querySelector('.overlay, .story');
/** Menu de pause ouvert sur l'écran `nom`. */
const enPause = (nom) => window.__kevlanterne.screen() === nom && [...document.querySelectorAll('.overlay button')].some((b) => b.textContent.trim() === 'Reprendre');

/** Toucher, puis attente du résultat ; sur l'émulateur lent un toucher se perd parfois : on réessaie. */
async function toucherVers(page, sel, libelle, fn, arg = null) {
  for (let essai = 1; essai <= 3; essai++) {
    if (sel.startsWith('text=') || (await page.evaluate((s) => !!document.querySelector(s), sel))) await tapOn(page, sel);
    if (await page.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false)) return check(true, libelle);
    console.log(`      essai ${essai} : ${libelle} pas encore là`);
  }
  await diag(libelle);
  return check(false, libelle);
}

/** Bouton retour, puis attente de l'état attendu. */
async function retourVers(page, libelle, fn, arg = null) {
  await back();
  if (await until(page, libelle, fn, 8000, arg)) check(true, libelle);
  else await diag(libelle);
}

// Journal d'Android en continu dans un fichier : il reste lisible même si l'émulateur s'arrête net.
mkdirSync('e2e/out', { recursive: true });
const journal = createWriteStream('e2e/out/logcat-continu.txt');
const logcat = spawn('adb', ['logcat', '-v', 'time'], { stdio: ['ignore', 'pipe', 'ignore'] });
logcat.stdout.pipe(journal);
const finJournal = () => {
  logcat.kill();
  const lignes = readFileSync('e2e/out/logcat-continu.txt', 'utf8').split('\n');
  const utiles = lignes.filter((l) => /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM|ActivityManager|Capacitor|AndroidRuntime|DEBUG|libc|GL/i.test(l));
  console.log(`      journal continu (${lignes.length} lignes), dernières lignes utiles :\n${utiles.slice(-60).map((l) => '      | ' + l.trim()).join('\n')}`);
};

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(page, 'le jeu démarre', () => window.__kevlanterne?.screen() === 'title' && !!document.querySelector('[data-btn=new]') && !!document.getElementById('loader')?.classList.contains('done'), 120000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Charge les polices depuis les fichiers de l'appli (elles ne sont lues qu'à leur premier usage).
  await page.evaluate(() => Promise.all(['700 20px UnifrakturCook', '400 20px "Alegreya Sans"', '700 20px "Alegreya Sans"'].map((f) => document.fonts.load(f))).then(() => document.fonts.ready)).catch(() => {});
  check(
    await page.evaluate(() => ['UnifrakturCook', 'Alegreya Sans'].every((n) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded'))),
    'polices embarquées chargées (hors ligne)',
  );
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVLANTERNE natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await shot('1-titre');

  // Nouvelle partie : le choix de l'emplacement s'ouvre ; le retour le referme.
  await toucherVers(page, '[data-btn=new]', "choix de l'emplacement au toucher", () => !!document.querySelector('[data-slot="0"]'));
  await retourVers(page, "retour sur le choix de l'emplacement : il se referme", auCalme, 'title');
  await toucherVers(page, '[data-btn=new]', "choix de l'emplacement (à nouveau)", () => !!document.querySelector('[data-slot="0"]'));
  await toucherVers(page, '[data-slot="0"]', "création de l'équipe", () => window.__kevlanterne.screen() === 'create' && !!document.querySelector('[data-btn=start]'));
  await shot('2-creation');
  await retourVers(page, 'retour depuis la création : écran titre', auCalme, 'title');

  // Création au doigt (rôdeuse dans l'équipe), puis le prologue ; le retour le termine.
  await toucherVers(page, '[data-btn=new]', "choix de l'emplacement (création)", () => !!document.querySelector('[data-slot="0"]'));
  await toucherVers(page, '[data-slot="0"]', "création de l'équipe (à nouveau)", () => !!document.querySelector('[data-cls=rodeuse]'));
  await tapOn(page, '[data-cls=rodeuse]');
  await toucherVers(page, '[data-btn=start]', 'prologue', () => !!document.querySelector('.story [data-btn=story-next]'));
  // « Suite » au doigt : la page suivante du prologue (son début change ; le texte peut s'écrire peu à peu).
  await sleep(1500);
  const page1 = await page.evaluate(() => (document.querySelector('.story p')?.textContent ?? '').slice(0, 24));
  await toucherVers(page, '[data-btn=story-next]', 'prologue : page suivante au toucher', (t) => !document.querySelector('.story') || (document.querySelector('.story p')?.textContent ?? '').slice(0, 24) !== t, page1);
  if (await page.evaluate(() => !!document.querySelector('.story'))) await retourVers(page, 'retour pendant le prologue : arrivée à Morne', auCalme, 'town');
  else check(await until(page, 'arrivée à Morne', auCalme, 10000, 'town'), 'arrivée à Morne');
  const equipe = await page.evaluate(() => window.__kevlanterne.state().party.map((h) => h.cls));
  check(equipe.length === 4 && equipe.includes('rodeuse'), `équipe créée au doigt (${equipe.join(', ')})`);
  await shot('3-morne');

  // Bouton retour à Morne : pause ; une deuxième fois : elle se referme.
  await retourVers(page, "retour à Morne : pause (l'appli ne se ferme pas)", enPause, 'town');
  await retourVers(page, 'retour en pause : la pause se referme', auCalme, 'town');

  // Descente dans le Puits, puis pavé tactile.
  await toucherVers(page, '[data-place=puits]', 'le Puits au toucher', () => !!document.querySelector('[data-floor="1"]'));
  await toucherVers(page, '[data-floor="1"]', 'descente au premier étage', () => window.__kevlanterne.screen() === 'dungeon');
  await sleep(1500);
  await page.evaluate(() => document.querySelectorAll('.overlay [data-btn=note-ok], .overlay [data-btn=chest-ok], .overlay header .x').forEach((b) => b.click()));
  const p0 = await position(page);
  for (let i = 0; i < 4 && (await position(page)) === p0; i++) {
    await tapOn(page, '.dpad [data-act=fwd]');
    await sleep(900);
    if ((await position(page)) === p0) {
      await tapOn(page, '.dpad [data-act=turnR]');
      await sleep(900);
    }
  }
  const p1 = await position(page);
  if (!check(p1 !== p0 || (await ecran(page)) === 'battle', `pavé tactile : l'équipe bouge (${p0} → ${p1})`)) await diag('pavé tactile');
  await shot('4-puits');

  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence dans le Puits : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur)`);

  // Combat (provoqué s'il n'est pas venu tout seul) : le retour ne quitte pas, « Tout auto » le termine.
  if ((await ecran(page)) !== 'battle') {
    await page.evaluate(() => {
      const a = window.__kevlanterne.app;
      document.querySelectorAll('.overlay').forEach((o) => o.remove());
      a.queue = [{ t: 'battle', req: { foes: [{ id: 'rat' }, { id: 'crabe' }], ambush: null } }];
      a.flush();
    });
  }
  await until(page, 'écran de combat', () => window.__kevlanterne.screen() === 'battle' && !!document.querySelector('[data-auto="1"]'), 20000);
  await sleep(1200);
  await shot('5-combat');
  await back();
  await sleep(1500);
  check((await inForeground()) && (await ecran(page)) === 'battle', "retour en combat : on reste au combat (l'appli ne se ferme pas)");
  await toucherVers(page, '[data-auto="1"]', 'combat automatique au toucher', () => !!document.querySelector('[data-btn=results-ok]') || window.__kevlanterne.screen() !== 'battle');
  await until(page, 'fin du combat', () => !!document.querySelector('[data-btn=results-ok]'), 90000);
  await toucherVers(page, '[data-btn=results-ok]', 'retour au Puits après le combat', () => window.__kevlanterne.screen() !== 'battle');

  // Arrière-plan (bouton accueil) : partie enregistrée, pause au retour.
  await page.evaluate(() => document.querySelectorAll('.overlay [data-btn=note-ok], .overlay [data-btn=chest-ok], .overlay header .x').forEach((b) => b.click()));
  const lieu = await ecran(page);
  await page.evaluate(() => localStorage.removeItem('kevlanterne.slot.0'));
  await homeAndBack();
  await sleep(1500);
  const sauve = await page.evaluate(() => (localStorage.getItem('kevlanterne.slot.0') || '').length > 20);
  const pause = await page.evaluate(enPause, lieu);
  if (!check(sauve && pause, `après un passage en arrière-plan : partie enregistrée (${sauve}) et en pause (${pause})`)) await diag('après accueil');
  if (!pause) await back();

  // Paysage (téléphone tenu à l'horizontale), en pause : menu entier.
  await rotate(page, 1);
  const land = await page.evaluate(() => {
    const inside = (el) => { const b = el?.getBoundingClientRect(); return !!b && b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1; };
    const modal = document.querySelector('.overlay .modal');
    const btns = [...document.querySelectorAll('.overlay .modal button.btn:not(.x)')];
    return { w: innerWidth, h: innerHeight, landscape: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, modal: inside(modal), btns: btns.length };
  });
  check(land.landscape && !land.overflow && land.modal && land.btns >= 4, `paysage : menu de pause entier (${JSON.stringify(land)})`);
  await shot('6-paysage');
  await rotate(page, 0);

  // « Sauvegarder et quitter » au doigt, « Rallumer » proposé au titre, puis sortie.
  await toucherVers(page, 'text=Sauvegarder et quitter', 'titre après « Sauvegarder et quitter »', () => window.__kevlanterne.screen() === 'title');
  check(await page.evaluate(() => !!document.querySelector('[data-btn=continue]')), 'partie gardée : « Rallumer » proposé au titre');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
  logcat.kill();
} catch (err) {
  error = err;
  finJournal();
}
await finish(error);
