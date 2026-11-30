import { CONSUMABLES } from '../data/items';
import { monster } from '../data/monsters';
import type { SkillDef } from '../data/skills';
import { battleCtx, finishBattle, type BattleOutcome, type BattleSession } from '../core/battleFlow';
import { byKey, reachable, resolveRound, type Command } from '../core/combat';
import { living, type Fighter } from '../core/fighter';
import { heroAuto } from '../core/tactics';
import type { ConsumableId, GameState } from '../core/types';
import type { DungeonView } from '../render/dungeonView';
import { audio } from '../audio/audio';
import { append, banner, clear, h, sleep } from './dom';
import { pressable, usingKeyboard } from './focus';
import { commandPanel, foeTitle, itemPanel, targetPanel } from './battleMenu';
import type { CardData } from './heroCard';
import { playEvents } from './battleFx';
import type { Hud } from './hud';

type Pick = { kind: 'foe' | 'hero' | 'ko'; valid: Set<string>; done: (key: string) => void };

/** Combat au tour par tour : choix des ordres, ciblage, mise en scène des événements. */
export class BattleUi {
  readonly el = h('div.battle');
  private logEl = h('div.battle-log.panel');
  private tagsEl = h('div.foe-tags');
  private cmdEl = h('div.cmd.panel.ornate');
  private tags = new Map<string, HTMLElement>();
  private cmds: Command[] = [];
  private actorIdx = 0;
  private pick: Pick | null = null;
  private busy = false;
  private auto = false;
  private ended = false;

  constructor(
    private s: GameState,
    private sess: BattleSession,
    private view: DungeonView,
    private hud: Hud,
    private speed: () => number,
    private onEnd: (o: BattleOutcome, sess: BattleSession) => void,
  ) {
    this.el.append(this.tagsEl, this.logEl, this.cmdEl);
    const b = sess.battle;
    const foes = b.fighters.filter((f) => f.side === 'foe');
    view.showFoes(foes.map((f) => ({ key: f.key, id: f.monsterId, row: f.row })));
    for (const f of foes) {
      const tag = pressable(h('div.foe-tag', { onclick: () => this.clickFoe(f.key), 'data-foe': f.key }), f.name, () => this.clickFoe(f.key));
      this.tags.set(f.key, tag);
      this.tagsEl.append(tag);
    }
    this.refresh();
    this.say(sess.req.text ?? (foes.length === 1 ? `${foes[0]?.name} surgit des ténèbres !` : `${foes.length} ennemis surgissent des ténèbres !`));
    if (b.boss) {
      banner(this.el, foes.find((f) => f.boss)?.name ?? 'Gardien');
      audio.play('ambush');
    } else if (b.ambush === 'foes') {
      banner(this.el, 'Embuscade !');
      audio.play('ambush');
    } else if (b.ambush === 'heroes') banner(this.el, 'Attaque surprise !');
    hud.setMode('battle');
    this.startTurn();
  }

  private get b() {
    return this.sess.battle;
  }

  private heroes(): Fighter[] {
    return this.b.fighters.filter((f) => f.side === 'hero');
  }

  /** Héros encore à commander ce tour. */
  private actors(): Fighter[] {
    return this.heroes().filter((f) => f.hp > 0);
  }

  private say(text: string): void {
    this.logEl.textContent = text;
  }

  /** Cartes d’équipe et étiquettes des monstres. */
  private refresh(): void {
    const active = this.actors()[this.actorIdx]?.key;
    const cards: CardData[] = this.heroes().map((f) => {
      const hero = this.s.party[f.heroIdx];
      if (!hero) throw new Error('Héros manquant');
      return { hero, hp: f.hp, mp: f.mp, maxHp: f.maxHp, maxMp: f.maxMp, statuses: f.statuses, active: !this.busy && f.key === active };
    });
    this.hud.renderParty(cards);
    if (this.pick && this.pick.kind !== 'foe') {
      this.heroes().forEach((f, i) => this.hud.heroEl(i)?.classList.toggle('active', this.pick?.valid.has(f.key) ?? false));
    }
    for (const [key, tag] of this.tags) {
      const f = byKey(this.b, key);
      if (!f) continue;
      clear(tag);
      const pct = Math.max(0, (f.hp / f.maxHp) * 100);
      const def = monster(f.monsterId);
      append(tag, [
        h('div', {}, h('b', {}, f.name), ' ', h('span.lvl', {}, `niv. ${f.level}`)),
        h('div.bar2.hp', {}, h('i', { style: `width:${pct}%` })),
        f.statuses.length ? h('div.lvl', {}, f.statuses.map((x) => x.id).join(' · ')) : null,
      ]);
      tag.title = foeTitle(def);
      tag.classList.toggle('dead', f.hp <= 0);
      const pickable = !!this.pick && this.pick.kind === 'foe' && this.pick.valid.has(key);
      tag.classList.toggle('pick', pickable);
      tag.tabIndex = pickable ? 0 : -1;
      tag.setAttribute('aria-label', `${f.name}, niveau ${f.level}, ${Math.round(pct)} % de vie${pickable ? ' — cible possible' : ''}`);
    }
  }

  /** Repositionne les étiquettes sur les sprites (appelé à chaque image). */
  frame(): void {
    const w = window.innerWidth;
    const hh = window.innerHeight;
    for (const [key, tag] of this.tags) {
      const p = this.view.foeScreen(key, w, hh);
      if (!p) continue;
      tag.style.left = `${p.x}px`;
      tag.style.top = `${Math.max(60, p.top + (p.y - p.top) * 0.45)}px`;
    }
  }

  /* ------------------------------------------------------- ordres */

  private startTurn(): void {
    if (this.ended) return;
    this.cmds = [];
    this.actorIdx = 0;
    this.busy = false;
    if (this.auto) {
      void this.autoRound();
      return;
    }
    this.showCommands();
  }

  private current(): Fighter | undefined {
    return this.actors()[this.actorIdx];
  }

  private showCommands(): void {
    const f = this.current();
    clear(this.cmdEl);
    this.pick = null;
    this.refresh();
    if (!f) return;
    const panel = commandPanel(this.s, f, {
      back: this.actorIdx > 0 ? () => this.prevActor() : null,
      autoTurn: () => this.autoTurn(),
      toggleAuto: () => this.toggleAuto(),
      flee: this.b.canFlee ? () => void this.flee() : null,
      skill: (sk) => this.chooseSkill(f, sk),
      defend: () => this.commit({ actor: f.key, kind: 'defend' }),
      items: () => this.showItems(f),
    });
    this.cmdEl.append(...panel);
    this.focusPanel();
  }

  private showItems(f: Fighter): void {
    clear(this.cmdEl);
    this.cmdEl.append(...itemPanel(this.s, f, this.cmds, (id) => this.chooseItem(f, id), () => this.showCommands()));
    this.focusPanel();
  }

  private chooseSkill(f: Fighter, sk: SkillDef): void {
    audio.play('click');
    const cmd = (target?: string): Command => ({ actor: f.key, kind: 'skill', skill: sk.id, ...(target ? { target } : {}) });
    if (sk.target === 'enemy') {
      const valid = reachable(this.b, f, sk).map((x) => x.key);
      if (valid.length === 1) return this.commit(cmd(valid[0]));
      return this.askTarget('foe', valid, (k) => this.commit(cmd(k)), `${sk.name} : choisissez un ennemi.`);
    }
    if (sk.target === 'ally') return this.askTarget('hero', this.heroes().filter((x) => x.hp > 0).map((x) => x.key), (k) => this.commit(cmd(k)), `${sk.name} : choisissez un allié.`);
    if (sk.target === 'koAlly') {
      const ko = this.heroes().filter((x) => x.hp <= 0).map((x) => x.key);
      if (!ko.length) return this.say('Personne n’est tombé.');
      return this.askTarget('ko', ko, (k) => this.commit(cmd(k)), `${sk.name} : qui relever ?`);
    }
    this.commit(cmd());
  }

  private chooseItem(f: Fighter, id: ConsumableId): void {
    const c = CONSUMABLES[id];
    const cmd = (target?: string): Command => ({ actor: f.key, kind: 'item', item: id, ...(target ? { target } : {}) });
    if (c.target === 'ally') return this.askTarget('hero', this.heroes().filter((x) => x.hp > 0).map((x) => x.key), (k) => this.commit(cmd(k)), `${c.name} : sur qui ?`);
    if (c.target === 'koAlly') {
      const ko = this.heroes().filter((x) => x.hp <= 0).map((x) => x.key);
      if (!ko.length) return this.say('Personne n’est tombé.');
      return this.askTarget('ko', ko, (k) => this.commit(cmd(k)), `${c.name} : qui relever ?`);
    }
    this.commit(cmd());
  }

  private askTarget(kind: Pick['kind'], valid: string[], done: (k: string) => void, msg: string): void {
    this.pick = { kind, valid: new Set(valid), done };
    clear(this.cmdEl);
    this.cmdEl.append(targetPanel(msg, () => this.showCommands()));
    this.refresh();
    this.focusPanel();
  }

  /**
   * Au clavier, le focus suit le combat : première cible possible pendant un
   * ciblage, sinon premier ordre disponible (le panneau vient d’être reconstruit).
   */
  private focusPanel(): void {
    if (!usingKeyboard()) return;
    // premier tour : le panneau n’est pas encore dans la page
    if (!this.el.isConnected) return queueMicrotask(() => this.el.isConnected && this.focusPanel());
    const p = this.pick;
    let el: HTMLElement | null | undefined;
    if (p?.kind === 'foe') el = [...this.tags.entries()].find(([k]) => p.valid.has(k))?.[1];
    else if (p) el = this.hud.heroEl(this.heroes().findIndex((f) => p.valid.has(f.key)));
    el ??= this.cmdEl.querySelector<HTMLElement>('.grid .btn:not([disabled])') ?? this.cmdEl.querySelector<HTMLElement>('.btn');
    el?.focus({ preventScroll: true });
  }

  /** Échap : annule un ciblage ou le menu des objets et revient aux ordres. */
  cancel(): void {
    if (this.busy || this.ended || this.auto) return;
    if (this.pick || this.cmdEl.querySelector('[data-item]')) this.showCommands();
  }

  private clickFoe(key: string): void {
    if (this.pick?.kind === 'foe' && this.pick.valid.has(key)) {
      const done = this.pick.done;
      this.pick = null;
      done(key);
    }
  }

  /** Clic sur une carte d’équipe pendant un ciblage ; renvoie vrai si consommé. */
  heroClicked(idx: number): boolean {
    const key = `h${idx}`;
    if (this.pick && this.pick.kind !== 'foe' && this.pick.valid.has(key)) {
      const done = this.pick.done;
      this.pick = null;
      done(key);
      return true;
    }
    return false;
  }

  private commit(c: Command): void {
    this.cmds = this.cmds.filter((x) => x.actor !== c.actor);
    this.cmds.push(c);
    this.actorIdx += 1;
    if (this.actorIdx >= this.actors().length) void this.runRound(false);
    else this.showCommands();
  }

  private prevActor(): void {
    this.actorIdx = Math.max(0, this.actorIdx - 1);
    const f = this.current();
    if (f) this.cmds = this.cmds.filter((x) => x.actor !== f.key);
    this.showCommands();
  }

  private autoCmd(f: Fighter): Command {
    return heroAuto(this.b, f, { items: this.s.consumables, lueur: this.s.lantern.lueur, important: this.b.boss || this.b.fighters.some((x) => x.side === 'foe' && x.elite && x.hp > 0) });
  }

  /** Ordres automatiques pour les héros restants de ce tour. */
  autoTurn(): void {
    if (this.busy || this.ended) return;
    const rest = this.actors().slice(this.actorIdx);
    for (const f of rest) this.cmds.push(this.autoCmd(f));
    void this.runRound(false);
  }

  toggleAuto(): void {
    this.auto = !this.auto;
    if (this.auto && !this.busy) this.autoTurn();
    else if (!this.auto) this.say('Combat automatique désactivé : il reprendra la main au prochain tour.');
  }

  private async autoRound(): Promise<void> {
    clear(this.cmdEl);
    this.cmdEl.append(h('div.row', {}, h('div.who', {}, 'Combat automatique…'), h('div.spacer'), h('button.btn.small', { onclick: () => this.toggleAuto() }, 'Reprendre la main')));
    await sleep(120 / this.speed());
    if (this.ended) return;
    this.cmds = this.actors().map((f) => this.autoCmd(f));
    await this.runRound(false);
  }

  private async flee(): Promise<void> {
    if (this.busy) return;
    await this.runRound(true);
  }

  /* ------------------------------------------------------ résolution */

  private async runRound(flee: boolean): Promise<void> {
    this.busy = true;
    this.pick = null;
    if (!this.auto) clear(this.cmdEl);
    this.cmdEl.style.visibility = this.auto ? 'visible' : 'hidden';
    const ctx = battleCtx(this.s);
    // l’affichage lit les PV d’avant le tour, puis rejoue les événements
    const before = new Map(this.b.fighters.map((f) => [f.key, { hp: f.hp, mp: f.mp }]));
    const ev = resolveRound(ctx, this.b, this.cmds, flee);
    const after = new Map(this.b.fighters.map((f) => [f.key, { hp: f.hp, mp: f.mp, st: f.statuses }]));
    for (const f of this.b.fighters) {
      const b0 = before.get(f.key);
      if (b0) {
        f.hp = b0.hp;
        f.mp = b0.mp;
      }
    }
    await playEvents(ev, {
      b: this.b,
      el: this.el,
      view: this.view,
      speed: this.speed,
      say: (t) => this.say(t),
      pos: (k) => this.pos(k),
      refresh: () => this.refresh(),
    });
    for (const f of this.b.fighters) {
      const a = after.get(f.key);
      if (a) {
        f.hp = a.hp;
        f.mp = a.mp;
      }
    }
    this.cmdEl.style.visibility = 'visible';
    this.refresh();
    if (this.b.result) return this.finish();
    this.startTurn();
  }

  private pos(key: string): { x: number; y: number } {
    if (key.startsWith('h')) {
      const el = this.hud.heroEl(Number(key.slice(1)));
      const r = el?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + 8 } : { x: window.innerWidth / 2, y: window.innerHeight - 80 };
    }
    const p = this.view.foeScreen(key, window.innerWidth, window.innerHeight);
    return p ? { x: p.x, y: (p.y + p.top) / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    clear(this.cmdEl);
    this.cmdEl.style.display = 'none';
    const outcome = finishBattle(this.s, this.sess);
    if (outcome.result === 'win') audio.play('win');
    if (outcome.result === 'lose') audio.play('lose');
    this.onEnd(outcome, this.sess);
  }

  /** Nombre de monstres encore debout (tests, débogage). */
  foesLeft(): number {
    return living(this.b.fighters, 'foe').length;
  }

  dispose(): void {
    this.view.clearFoes();
    this.hud.setMode('explore');
    this.el.remove();
  }
}
