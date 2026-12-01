import { runBot, type BotReport } from '../core/bot';
import { startBattle, type BattleOutcome, type BattleSession } from '../core/battleFlow';
import { descendTo, here, type ExploreEvent } from '../core/explore';
import { guideTarget, settleGuide } from '../core/guide';
import { hashSeed } from '../core/rng';
import { readSlot, SLOT_COUNT, writeSlot, type Store } from '../core/save';
import { isDark, lanternCap, newGame } from '../core/state';
import { arriveInTown, type Waypoint } from '../core/town';
import type { GameState } from '../core/types';
import { DungeonView } from '../render/dungeonView';
import { audio } from '../audio/audio';
import { BattleUi } from '../ui/battleUi';
import { banner, clear, toast } from '../ui/dom';
import { GuideHand } from '../ui/guideHand';
import { Hud } from '../ui/hud';
import { chestCard, merchantModal, noteCard, optionsModal, pauseMenu, storyScreen } from '../ui/menus';
import { resultsCard } from '../ui/results';
import { openParty } from '../ui/partyUi';
import { createScreen, titleScreen } from '../ui/screens';
import { TownUi } from '../ui/townUi';
import { defaultPicks } from '../data/classes';
import { fieldAction } from './fieldActions';
import { AdaptiveQuality } from './adaptive';
import { applyFieldEvents, type FieldCtx } from './fieldEvents';
import { Input, type Action } from './input';
import { loadSettings, saveSettings, type Settings } from './settings';

export type Screen = 'title' | 'create' | 'town' | 'dungeon' | 'battle';

/** Chef d’orchestre : écrans, exploration, combats, sauvegardes. */
export class App {
  screen: Screen = 'title';
  s: GameState | null = null;
  slot = 0;
  settings: Settings;
  private view: DungeonView | null = null;
  private hud: Hud;
  private guide: GuideHand;
  private town: TownUi | null = null;
  private battle: BattleUi | null = null;
  private layer: HTMLElement;
  private last = performance.now();
  private queue: ExploreEvent[] = [];
  private busyUntil = 0;
  private input: Input;
  private saveTimer = 0;
  /** Images 3D rendues depuis le lancement (tests : pause quand l’onglet est caché). */
  framesRendered = 0;
  /** Baisse de qualité automatique (désactivable pour les tests). */
  readonly adapt = new AdaptiveQuality(!window.__kevlanterneFixedQuality);

  constructor(
    private canvas: HTMLCanvasElement,
    private root: HTMLElement,
    private store: Store,
  ) {
    this.settings = loadSettings(store);
    audio.setVolumes(this.settings);
    this.layer = document.createElement('div');
    this.layer.className = 'layer';
    root.append(this.layer);
    this.hud = new Hud(
      (a) => this.action(a),
      (i) => this.heroClick(i),
    );
    this.guide = new GuideHand(this.hud.el);
    this.input = new Input((a) => this.action(a), window, () => this.screen === 'dungeon' && !this.root.querySelector('.overlay, .story'));
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => document.hidden && this.autosave());
    window.addEventListener('pagehide', () => this.autosave());
    requestAnimationFrame(this.loop);
    this.showTitle();
  }

  /* ------------------------------------------------------------ écrans */

  private setScreen(sc: Screen): void {
    this.screen = sc;
    document.body.dataset.screen = sc;
    this.canvas.style.visibility = sc === 'dungeon' || sc === 'battle' ? 'visible' : 'hidden';
  }

  private clearLayer(): void {
    clear(this.layer);
    this.town = null;
  }

  showTitle(): void {
    this.battle?.dispose();
    this.battle = null;
    this.clearLayer();
    this.setScreen('title');
    audio.ambience(0);
    this.layer.append(
      titleScreen(this.store, this.settings.lastSlot, {
        continue: (slot) => this.load(slot),
        play: () => this.quickStart(),
        newGame: (slot) => this.showCreate(slot),
        options: () => this.options(),
      }),
    );
  }

  private showCreate(slot: number): void {
    this.clearLayer();
    this.setScreen('create');
    this.layer.append(
      createScreen(
        (r) => {
          const seed = hashSeed(`${Date.now()}-${Math.random()}`);
          this.start(newGame({ seed, party: r.party, difficulty: r.difficulty }), slot);
          storyScreen(this.root, 'intro', () => this.goTown([]));
        },
        () => this.showTitle(),
      ),
    );
  }

  /**
   * Départ rapide d’un nouveau joueur : la Compagnie proposée par défaut, en
   * difficulté normale, sur le premier emplacement libre, et directement au
   * premier étage du Puits, où la main fantôme montre le premier pas.
   */
  quickStart(): void {
    const free = Array.from({ length: SLOT_COUNT }, (_, i) => readSlot(this.store, i)).findIndex((x) => !x.file && !x.error);
    const seed = hashSeed(`${Date.now()}-${Math.random()}`);
    this.start(newGame({ seed, party: defaultPicks(), difficulty: 'normal' }), Math.max(0, free));
    descendTo(this.s as GameState, { floor: 1, x: -1, y: -1 });
    this.enterDungeon();
  }

  /** Démarre une partie (nouvelle ou chargée) sur un emplacement. */
  start(s: GameState, slot: number): void {
    this.s = s;
    this.slot = slot;
    this.settings.lastSlot = slot;
    saveSettings(this.store, this.settings);
  }

  load(slot: number): void {
    const info = readSlot(this.store, slot);
    if (!info.file) {
      toast(this.root, info.error ? `Sauvegarde illisible : ${info.error}` : 'Emplacement vide.');
      return;
    }
    this.start(info.file.game, slot);
    if (info.restored) toast(this.root, 'Sauvegarde abîmée : la copie de secours a été chargée.', 3500);
    if (this.s?.location.kind === 'dungeon') this.enterDungeon();
    else this.goTown([]);
  }

  autosave(): void {
    if (!this.s || this.screen === 'title' || this.screen === 'create' || this.screen === 'battle') return;
    try {
      writeSlot(this.store, this.slot, this.s);
    } catch (e) {
      console.warn('Sauvegarde impossible', e);
      toast(this.root, 'Sauvegarde impossible : espace de stockage plein ?');
    }
  }

  goTown(msgs: string[]): void {
    const s = this.s;
    if (!s) return;
    this.battle?.dispose();
    this.battle = null;
    const paid = arriveInTown(s);
    this.clearLayer();
    this.setScreen('town');
    audio.ambience(0);
    this.town = new TownUi(s, {
      descend: (wp) => this.descend(wp),
      party: () => openParty(this.root, s, 0, () => this.town?.render()),
      menu: () => this.pause(),
      save: () => (this.autosave(), toast(this.root, 'Partie sauvegardée.')),
    });
    this.layer.append(this.town.el);
    for (const m of [...msgs, ...paid]) toast(this.root, m, 3200);
    this.autosave();
  }

  private descend(wp: Waypoint): void {
    const s = this.s;
    if (!s) return;
    if (s.party.every((p) => p.hp <= 0)) return toast(this.root, 'Personne n’est en état de descendre.');
    audio.play('stairs');
    descendTo(s, wp);
    this.enterDungeon();
  }

  private ensureView(): DungeonView {
    if (!this.view) {
      this.view = new DungeonView(this.canvas, this.adapt.resolve(this.settings.quality));
      this.resize();
      this.adapt.rest();
    }
    return this.view;
  }

  enterDungeon(): void {
    const s = this.s;
    if (!s || s.location.kind !== 'dungeon') return;
    this.clearLayer();
    this.setScreen('dungeon');
    this.layer.append(this.hud.el);
    this.hud.setMode('explore');
    this.hud.clearLog();
    this.ensureView();
    const f = this.syncView();
    audio.ambience(f.zone);
    this.hud.update(s);
    banner(this.layer, f.def.name);
    this.hud.log(f.def.intro, 'lore');
    this.syncGuide();
    this.autosave();
  }

  /** Main fantôme du premier pas : affichée tant que l’équipe n’a pas marché. */
  private syncGuide(): void {
    const s = this.s;
    if (s && settleGuide(s)) this.autosave();
    this.guide.show(s && this.screen === 'dungeon' ? guideTarget(s) : null);
  }

  /** Recale la vue 3D sur la case courante (sans animation) ; renvoie l’étage. */
  private syncView(): ReturnType<typeof here>['f'] {
    const s = this.s as GameState;
    const { f, x, y, dir } = here(s);
    if (s.location.kind === 'dungeon' && this.view) {
      this.view.sync(s, f);
      this.view.setPose(x, y, dir, false);
    }
    return f;
  }

  private resize(): void {
    this.view?.resize(window.innerWidth, window.innerHeight);
  }

  /* ---------------------------------------------------------- actions */

  private blocked(): boolean {
    return !!this.root.querySelector('.overlay, .story') || performance.now() < this.busyUntil;
  }

  action(a: Action | 'examine'): void {
    const s = this.s;
    if (!s) return;
    if (this.screen === 'battle') {
      if (a === 'auto') this.battle?.autoTurn();
      if (a === 'menu') this.battle?.cancel();
      return;
    }
    if (this.screen === 'town') {
      if (a === 'party') openParty(this.root, s, 0, () => this.town?.render());
      if (a === 'menu' && !this.root.querySelector('.overlay')) this.pause();
      return;
    }
    if (this.screen !== 'dungeon') return;
    if (a === 'menu') {
      if (!this.root.querySelector('.overlay')) this.pause();
      return;
    }
    if (this.blocked()) return;
    const v = this.view;
    if (!v) return;
    fieldAction(a, { s, view: v, hud: this.hud, root: this.root, smooth: this.settings.smoothMoves, handle: (ev) => this.handle(ev), afterField: () => this.afterField() });
  }

  private heroClick(i: number): void {
    if (this.screen === 'battle') {
      this.battle?.heroClicked(i);
      return;
    }
    if (this.s && !this.blocked()) openParty(this.root, this.s, i, () => this.afterField());
  }

  /** Après la fiche d’équipe : la pierre de retour a pu ramener l’équipe en ville. */
  private afterField(): void {
    const s = this.s;
    if (!s) return;
    if (s.location.kind === 'town' && this.screen === 'dungeon') {
      audio.play('shrine');
      this.goTown(['La pierre de retour vous ramène à Morne.']);
      return;
    }
    this.hud.update(s);
  }

  /** Applique les événements d’exploration, dans l’ordre. */
  private handle(ev: ExploreEvent[]): void {
    const s = this.s;
    const v = this.view;
    if (!s || !v) return;
    const ctx: FieldCtx = { s, view: v, hud: this.hud, layer: this.layer, autosave: () => this.autosave(), goTown: (m) => this.goTown(m), defer: (e) => this.queue.push(e) };
    const go = applyFieldEvents(ev, ctx);
    this.syncGuide();
    if (!go) return;
    v.sync(s, here(s).f);
    this.hud.update(s);
    this.busyUntil = performance.now() + 60;
    this.flush();
  }

  /** Ouvre, l’une après l’autre, les fenêtres déclenchées par un pas. */
  private flush(): void {
    const s = this.s;
    if (!s || this.screen !== 'dungeon') return;
    const e = this.queue.shift();
    if (!e) return;
    const next = (): void => this.flush();
    switch (e.t) {
      case 'chest':
        chestCard(this.root, e.items, e.gold, e.shards, next);
        break;
      case 'note':
        noteCard(this.root, e.title, e.text, next);
        break;
      case 'merchant':
        merchantModal(this.root, s, e.name, () => (this.hud.update(s), next()));
        break;
      case 'battle':
        this.queue = [];
        this.busyUntil = performance.now() + 400;
        setTimeout(() => this.beginBattle(startBattle(s, e.req)), this.settings.smoothMoves ? 220 : 0);
        break;
      default:
        next();
    }
  }

  private beginBattle(sess: BattleSession): void {
    const s = this.s;
    const v = this.view;
    if (!s || !v) return;
    this.setScreen('battle');
    v.shake();
    this.guide.show(null);
    this.battle = new BattleUi(s, sess, v, this.hud, () => this.settings.battleSpeed, (o, se) => this.endBattle(o, se));
    this.layer.append(this.battle.el);
  }

  private endBattle(o: BattleOutcome, sess: BattleSession): void {
    const s = this.s;
    if (!s) return;
    setTimeout(() => {
      this.battle?.dispose();
      this.battle = null;
      if (o.result === 'lose') {
        resultsCard(this.root, s, o, () => this.goTown([]), sess.battle);
        return;
      }
      this.setScreen('dungeon');
      this.syncView();
      this.hud.update(s);
      this.syncGuide();
      this.autosave();
      resultsCard(this.root, s, o, () => {
        if (o.ending) storyScreen(this.root, 'ending', () => this.goTown(['La Lanterne Noire brûle de nouveau. Le monte-charge descend désormais jusqu’à l’Abîme.']));
      }, sess.battle);
    }, 700 / this.settings.battleSpeed);
  }

  private pause(): void {
    if (this.s) pauseMenu(this.root, this.s, { save: () => this.autosave(), options: () => this.options(), quit: () => this.showTitle(), close: () => {} });
  }

  private options(): void {
    optionsModal(this.root, this.settings, (st) => {
      const qualityChanged = st.quality !== this.settings.quality;
      this.settings = st;
      audio.setVolumes(st);
      saveSettings(this.store, st);
      if (qualityChanged) this.rebuildView();
    });
  }

  /** Applique une nouvelle qualité en recréant la vue 3D. */
  private rebuildView(): void {
    if (!this.view) return;
    this.view.dispose();
    this.view = null;
    if (this.s?.location.kind !== 'dungeon') return;
    this.ensureView();
    this.syncView();
  }

  /* ------------------------------------------------------------ boucle */

  private loop = (now: number): void => {
    requestAnimationFrame(this.loop);
    const ms = now - this.last;
    const dt = Math.min(0.05, ms / 1000);
    this.last = now;
    // onglet caché : ni rendu ni temps de jeu (batterie), même si le navigateur continue d’appeler
    if (document.hidden) return this.adapt.rest();
    const s = this.s;
    if (s && this.screen !== 'title' && this.screen !== 'create') {
      s.stats.playTime += dt;
      this.saveTimer += dt;
      if (this.saveTimer > 60) {
        this.saveTimer = 0;
        this.autosave();
      }
    }
    if ((this.screen === 'dungeon' || this.screen === 'battle') && this.view && s) {
      this.view.setLight(s.lantern.lueur / lanternCap(s), isDark(s));
      this.view.frame(dt);
      this.framesRendered++;
      this.battle?.frame();
      if (this.adapt.frame(ms, this.settings.quality, this.view.quality.name, this.screen === 'dungeon' && !this.view.animating && !this.blocked())) {
        this.rebuildView();
        toast(this.root, `Images trop lentes : qualité graphique abaissée (${this.view?.quality.name ?? ''}).`, 3200);
      }
    }
    this.input.tick(dt, !this.blocked() && !this.view?.animating);
  };

  /* ------------------------------------------------------ débogage, tests */

  /** Joue automatiquement (bot du moteur) puis resynchronise l’affichage. */
  debugBot(opts: { maxActions?: number; stopAtFloor?: number; abyssDepth?: number }): BotReport | null {
    const s = this.s;
    if (!s) return null;
    const rep = runBot(s, opts);
    if (s.location.kind === 'dungeon') this.enterDungeon();
    else this.goTown([]);
    return rep;
  }
}
