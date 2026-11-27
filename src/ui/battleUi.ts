import { CONSUMABLES } from '../data/items';
import { monster } from '../data/monsters';
import { skill as skillDef, type SkillDef } from '../data/skills';
import { battleCtx, finishBattle, type BattleOutcome, type BattleSession } from '../core/battleFlow';
import { byKey, reachable, resolveRound, type BattleEvent, type Command } from '../core/combat';
import { living, type Fighter } from '../core/fighter';
import { heroAuto } from '../core/tactics';
import type { ConsumableId, GameState } from '../core/types';
import type { DungeonView } from '../render/dungeonView';
import { audio } from '../audio/audio';
import { append, banner, clear, floatText, h, icon, ICONS, sleep } from './dom';
import type { CardData } from './heroCard';
import type { Hud } from './hud';

const ELEM_NAMES: Record<string, string> = { phys: '', feu: 'feu', givre: 'givre', foudre: 'foudre', sacre: 'sacré', ombre: 'ombre', poison: 'poison' };
const TARGET_HINT: Record<string, string> = {
  enemy: 'un ennemi',
  enemies: 'tous les ennemis',
  frontRow: 'rang avant ennemi',
  ally: 'un allié',
  allies: 'toute l’équipe',
  self: 'soi',
  koAlly: 'un allié tombé',
};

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
      const tag = h('div.foe-tag', { onclick: () => this.clickFoe(f.key), 'data-foe': f.key });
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
      tag.title = `${def.desc}${def.weak.length ? `\nFaible : ${def.weak.map((e) => ELEM_NAMES[e] || e).join(', ')}` : ''}${def.resist.length ? `\nRésiste : ${def.resist.map((e) => ELEM_NAMES[e] || e).join(', ')}` : ''}`;
      tag.classList.toggle('dead', f.hp <= 0);
      tag.classList.toggle('pick', !!this.pick && this.pick.kind === 'foe' && this.pick.valid.has(key));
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

  private canPay(f: Fighter, sk: SkillDef): boolean {
    return f.mp >= sk.cost && (!sk.lueur || this.s.lantern.lueur >= sk.lueur);
  }

  private showCommands(): void {
    const f = this.current();
    clear(this.cmdEl);
    this.pick = null;
    this.refresh();
    if (!f) return;
    const head = h(
      'div.row',
      {},
      h('div.who', {}, `${f.name} — que faire ?`),
      h('div.spacer'),
      this.actorIdx > 0 ? h('button.btn.small.ghost', { onclick: () => this.prevActor() }, icon(ICONS.back, 'ic'), 'Retour') : null,
      h('button.btn.small', { onclick: () => this.autoTurn(), title: 'Ordres automatiques pour ce tour (R)' }, icon(ICONS.auto, 'ic'), 'Auto'),
      h('button.btn.small', { onclick: () => this.toggleAuto(), 'data-auto': '1', title: 'Combat automatique jusqu’à la fin' }, 'Tout auto'),
      this.b.canFlee ? h('button.btn.small.danger', { onclick: () => void this.flee() }, icon(ICONS.flee, 'ic'), 'Fuir') : null,
    );
    const grid = h('div.grid');
    for (const [id] of f.skills) {
      const sk = skillDef(id);
      const pay = this.canPay(f, sk);
      const cost = [sk.cost ? `${sk.cost} FE` : '', sk.lueur ? `${sk.lueur} lueur` : ''].filter(Boolean).join(' · ');
      grid.append(
        h(
          'button.btn',
          { onclick: () => this.chooseSkill(f, sk), disabled: !pay, title: `${sk.desc} — cible : ${TARGET_HINT[sk.target] ?? ''}`, 'data-skill': id },
          h('span', {}, sk.name),
          h('small', {}, [cost || 'gratuit', sk.elem && sk.elem !== 'phys' ? ELEM_NAMES[sk.elem] : ''].filter(Boolean).join(' · ')),
        ),
      );
    }
    grid.append(h('button.btn', { onclick: () => this.commit({ actor: f.key, kind: 'defend' }), title: 'Réduit les dégâts subis et rend un peu de Ferveur.' }, h('span', {}, 'Défendre'), h('small', {}, '+ Ferveur')));
    grid.append(h('button.btn', { onclick: () => this.showItems(f) }, h('span', {}, 'Objets'), h('small', {}, 'sac de l’équipe')));
    this.cmdEl.append(head, grid);
  }

  private showItems(f: Fighter): void {
    clear(this.cmdEl);
    const grid = h('div.grid');
    const ids = (Object.keys(CONSUMABLES) as ConsumableId[]).filter((id) => CONSUMABLES[id].battle);
    for (const id of ids) {
      const c = CONSUMABLES[id];
      const n = this.s.consumables[id] - this.cmds.filter((x) => x.kind === 'item' && x.item === id).length;
      grid.append(h('button.btn', { onclick: () => this.chooseItem(f, id), disabled: n <= 0, title: c.desc }, h('span', {}, c.name), h('small', {}, `× ${n}`)));
    }
    this.cmdEl.append(h('div.row', {}, h('div.who', {}, `${f.name} — objets`), h('div.spacer'), h('button.btn.small.ghost', { onclick: () => this.showCommands() }, icon(ICONS.back, 'ic'), 'Retour')), grid);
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
    this.cmdEl.append(h('div.row', {}, h('div.who', {}, msg), h('div.spacer'), h('button.btn.small.ghost', { onclick: () => this.showCommands() }, icon(ICONS.back, 'ic'), 'Annuler')));
    this.refresh();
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
    await this.play(ev, after);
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

  private async play(ev: BattleEvent[], after: Map<string, { hp: number; mp: number }>): Promise<void> {
    const sp = () => this.speed();
    for (const e of ev) {
      const f = 'target' in e ? byKey(this.b, e.target) : undefined;
      switch (e.t) {
        case 'act': {
          const a = byKey(this.b, e.actor);
          this.say(`${a?.name ?? ''} : ${e.label}`);
          if (a?.side === 'foe') this.view.lungeFoe(a.key);
          const sk = e.skill ? skillDef(e.skill) : null;
          if (sk && (sk.kind === 'mag' || sk.kind === 'debuff')) audio.play('magic');
          await sleep(380 / sp());
          break;
        }
        case 'dmg': {
          if (!f) break;
          f.hp = Math.max(0, f.hp - e.amount);
          const p = this.pos(e.target);
          floatText(this.el, p.x, p.y, e.crit ? `${e.amount} !` : String(e.amount), e.crit ? 'crit' : e.weak ? 'weak' : '');
          if (e.absorbed > 0) floatText(this.el, p.x + 30, p.y - 20, `(${e.absorbed} absorbés)`, 'miss');
          if (f.side === 'foe') this.view.hitFoe(f.key);
          else this.view.shake();
          audio.play(e.crit ? 'crit' : 'hit');
          this.refresh();
          await sleep(260 / sp());
          break;
        }
        case 'heal': {
          if (!f) break;
          f.hp = Math.min(f.maxHp, f.hp + e.amount);
          const p = this.pos(e.target);
          floatText(this.el, p.x, p.y, `+${e.amount}`, 'heal');
          audio.play('heal');
          this.refresh();
          await sleep(220 / sp());
          break;
        }
        case 'mp': {
          if (!f) break;
          f.mp = Math.max(0, Math.min(f.maxMp, f.mp + e.amount));
          const p = this.pos(e.target);
          floatText(this.el, p.x, p.y, `${e.amount > 0 ? '+' : ''}${e.amount} FE`, 'mp');
          this.refresh();
          await sleep(160 / sp());
          break;
        }
        case 'miss': {
          const p = this.pos(e.target);
          floatText(this.el, p.x, p.y, 'Raté', 'miss');
          audio.play('miss');
          await sleep(220 / sp());
          break;
        }
        case 'status':
          if (f && e.on) {
            const p = this.pos(e.target);
            floatText(this.el, p.x, p.y - 26, e.status, 'miss');
          }
          break;
        case 'ko':
          if (f) {
            f.hp = 0;
            if (f.side === 'foe') this.view.killFoe(f.key);
            audio.play('ko');
            this.say(`${f.name} ${f.side === 'foe' ? 'est vaincu' : 'tombe'} !`);
            this.refresh();
            await sleep(420 / sp());
          }
          break;
        case 'revive':
          if (f) {
            f.hp = after.get(f.key)?.hp ?? 1;
            audio.play('heal');
            this.refresh();
          }
          break;
        case 'text':
          this.say(e.msg);
          await sleep(420 / sp());
          break;
        case 'flee':
          this.say(e.ok ? 'Vous prenez la fuite !' : 'Impossible de fuir !');
          await sleep(500 / sp());
          break;
        case 'gold':
          this.say(`${e.amount} pièces d’or volées.`);
          audio.play('coin');
          await sleep(300 / sp());
          break;
        case 'end':
          break;
      }
    }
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
