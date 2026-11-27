import { ABYSS_BASE } from '../data/floors';
import { runBot, type BotReport } from '../core/bot';
import { startBattle, type BattleOutcome, type BattleSession } from '../core/battleFlow';
import { enterFloor, examine, here, move, turn, useOil, type ExploreEvent, type MoveDir } from '../core/explore';
import { getFloor } from '../core/floor';
import { hashSeed } from '../core/rng';
import { readSlot, writeSlot, type Store } from '../core/save';
import { isDark, lanternCap, newGame, rngOf } from '../core/state';
import { arriveInTown, type Waypoint } from '../core/town';
import type { GameState } from '../core/types';
import { DungeonView } from '../render/dungeonView';
import { resolveQuality } from '../render/quality';
import { audio } from '../audio/audio';
import { BattleUi } from '../ui/battleUi';
import { banner, clear, toast } from '../ui/dom';
import { Hud } from '../ui/hud';
import { chestCard, mapModal, merchantModal, noteCard, optionsModal, pauseMenu, resultsCard, storyScreen } from '../ui/menus';
import { openParty } from '../ui/partyUi';
import { createScreen, titleScreen } from '../ui/screens';
import { TownUi } from '../ui/townUi';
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
  private town: TownUi | null = null;
  private battle: BattleUi | null = null;
  private layer: HTMLElement;
  private last = performance.now();
  private queue: ExploreEvent[] = [];
  private busyUntil = 0;
  private input: Input;
  private saveTimer = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private root: HTMLElement,
    private store: Store,
  ) {
    this.settings = loadSettings(store);
    audio.sfxVol = this.settings.sfx;
    audio.musicVol = this.settings.music;
    this.layer = document.createElement('div');
    this.layer.className = 'layer';
    root.append(this.layer);
    this.hud = new Hud(
      (a) => this.action(a),
      (i) => this.heroClick(i),
    );
    this.input = new Input((a) => this.action(a), canvas);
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
    if (!this.s || this.screen === 'title' || this.screen === 'create') return;
    if (this.screen === 'battle') return;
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
    if (wp.floor > ABYSS_BASE) {
      s.abyssSeed = rngOf(s).int(1, 2 ** 30);
      enterFloor(s, ABYSS_BASE + Math.max(1, s.abyssBest));
    } else if (wp.x >= 0 && wp.floor > 1) enterFloor(s, wp.floor, { x: wp.x, y: wp.y });
    else enterFloor(s, wp.floor);
    this.enterDungeon();
  }

  private ensureView(): DungeonView {
    if (!this.view) {
      this.view = new DungeonView(this.canvas, resolveQuality(this.settings.quality));
      this.resize();
    }
    return this.view;
  }

  private enterDungeon(): void {
    const s = this.s;
    if (!s || s.location.kind !== 'dungeon') return;
    this.clearLayer();
    this.setScreen('dungeon');
    this.layer.append(this.hud.el);
    this.hud.setMode('explore');
    this.hud.clearLog();
    const { f, x, y, dir } = here(s);
    const v = this.ensureView();
    v.sync(s, f);
    v.setPose(x, y, dir, false);
    audio.ambience(f.zone);
    this.hud.update(s);
    banner(this.layer, f.def.name);
    this.hud.log(f.def.intro, 'lore');
    this.autosave();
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
    switch (a) {
      case 'fwd':
      case 'back':
      case 'left':
      case 'right': {
        if (v.animating && this.settings.smoothMoves) return;
        const ev = move(s, a as MoveDir);
        const moved = ev.some((e) => e.t === 'step');
        if (moved && s.location.kind === 'dungeon') v.setPose(s.location.x, s.location.y, s.location.dir, this.settings.smoothMoves);
        this.handle(ev);
        break;
      }
      case 'turnL':
      case 'turnR': {
        if (v.animating && this.settings.smoothMoves) return;
        this.handle(turn(s, a === 'turnL' ? 'left' : 'right'));
        if (s.location.kind === 'dungeon') v.setPose(s.location.x, s.location.y, s.location.dir, this.settings.smoothMoves, 0.16);
        break;
      }
      case 'use':
      case 'examine':
        this.handle(examine(s));
        break;
      case 'map':
        mapModal(this.root, s, () => {});
        break;
      case 'party':
        openParty(this.root, s, 0, () => this.afterField());
        break;
      case 'oil':
        if (s.lantern.lueur >= lanternCap(s)) this.hud.log('La lanterne est déjà pleine.');
        else if (useOil(s)) {
          this.hud.log('Vous versez de l’huile dans la lanterne. La flamme reprend.', 'good');
          audio.play('heal');
        } else this.hud.log('Plus d’huile !', 'bad');
        this.hud.update(s);
        break;
      default:
        break;
    }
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
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      if (!e) continue;
      switch (e.t) {
        case 'msg':
          this.hud.log(e.text, e.tone);
          break;
        case 'bump':
          v.bump();
          audio.play('bump');
          break;
        case 'step':
          audio.play('step');
          break;
        case 'turn':
          audio.play('turn');
          break;
        case 'door':
        case 'lever':
        case 'secret':
          audio.play('door');
          break;
        case 'floor': {
          const f = getFloor(e.floor, s.abyssSeed);
          audio.play('stairs');
          v.sync(s, f);
          if (s.location.kind === 'dungeon') v.setPose(s.location.x, s.location.y, s.location.dir, false);
          audio.ambience(f.zone);
          banner(this.layer, f.def.name);
          this.hud.clearLog();
          this.autosave();
          break;
        }
        case 'town':
          this.goTown([]);
          return;
        case 'chest':
          audio.play('chest');
          this.queue.push(e);
          break;
        case 'trap':
          if (!e.avoided) {
            v.shake();
            audio.play('trap');
          }
          break;
        case 'teleport':
          if (s.location.kind === 'dungeon') v.setPose(s.location.x, s.location.y, s.location.dir, false);
          audio.play('magic');
          break;
        case 'spin':
          if (s.location.kind === 'dungeon') v.setPose(s.location.x, s.location.y, s.location.dir, true, 0.5);
          break;
        case 'shrine':
          audio.play('shrine');
          this.autosave();
          break;
        case 'fountain':
          audio.play('heal');
          break;
        case 'key':
          audio.play('coin');
          break;
        case 'note':
        case 'merchant':
        case 'battle':
          this.queue.push(e);
          break;
        case 'dark':
          break;
      }
    }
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
    this.battle = new BattleUi(s, sess, v, this.hud, () => this.settings.battleSpeed, (o, se) => this.endBattle(o, se));
    this.layer.append(this.battle.el);
  }

  private endBattle(o: BattleOutcome, _sess: BattleSession): void {
    const s = this.s;
    if (!s) return;
    setTimeout(() => {
      this.battle?.dispose();
      this.battle = null;
      if (o.result === 'lose') {
        resultsCard(this.root, s, o, () => this.goTown([]));
        return;
      }
      this.setScreen('dungeon');
      if (s.location.kind === 'dungeon' && this.view) {
        this.view.sync(s, here(s).f);
        this.view.setPose(s.location.x, s.location.y, s.location.dir, false);
      }
      this.hud.update(s);
      this.autosave();
      resultsCard(this.root, s, o, () => {
        if (o.ending) storyScreen(this.root, 'ending', () => this.goTown(['La Lanterne Noire brûle de nouveau. Le monte-charge descend désormais jusqu’à l’Abîme.']));
      });
    }, 700 / this.settings.battleSpeed);
  }

  private pause(): void {
    const s = this.s;
    if (!s) return;
    pauseMenu(this.root, s, {
      save: () => this.autosave(),
      options: () => this.options(),
      quit: () => this.showTitle(),
      close: () => {},
    });
  }

  private options(): void {
    optionsModal(this.root, this.settings, (st) => {
      const qualityChanged = st.quality !== this.settings.quality;
      this.settings = st;
      audio.sfxVol = st.sfx;
      audio.musicVol = st.music;
      audio.applyVolumes();
      saveSettings(this.store, st);
      if (qualityChanged && this.view) {
        // la nouvelle qualité s’applique en recréant la vue
        this.view.dispose();
        this.view = null;
        if (this.s?.location.kind === 'dungeon') {
          const v = this.ensureView();
          const { f, x, y, dir } = here(this.s);
          v.sync(this.s, f);
          v.setPose(x, y, dir, false);
        }
      }
    });
  }

  /* ------------------------------------------------------------ boucle */

  private loop = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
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
      this.battle?.frame();
    }
    this.input.tick(dt, !this.blocked() && !this.view?.animating);
    requestAnimationFrame(this.loop);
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

  /** Termine le combat en cours automatiquement (tests). */
  debugWinBattle(): boolean {
    return !!this.battle && (this.battle.toggleAuto(), true);
  }
}
