import { audio } from '../audio/audio';
import type { Battle, BattleEvent } from '../core/combat';
import { byKey } from '../core/combat';
import { skill as skillDef } from '../data/skills';
import type { DungeonView } from '../render/dungeonView';
import { floatText, sleep } from './dom';

/** Ce dont la mise en scène d’un tour a besoin. */
export interface FxCtx {
  b: Battle;
  el: HTMLElement;
  view: DungeonView;
  speed: () => number;
  say(text: string): void;
  /** Position écran (px CSS) d’un combattant, pour les nombres flottants. */
  pos(key: string): { x: number; y: number };
  refresh(): void;
}

/**
 * Rejoue les événements d’un tour : les PV affichés partent des valeurs d’avant
 * le tour et suivent chaque coup, soin ou K.-O., avec sons et nombres flottants.
 */
export async function playEvents(ev: readonly BattleEvent[], c: FxCtx): Promise<void> {
const sp = () => c.speed();
  for (const e of ev) {
    const f = 'target' in e ? byKey(c.b, e.target) : undefined;
    switch (e.t) {
      case 'act': {
        const a = byKey(c.b, e.actor);
        c.say(`${a?.name ?? ''} : ${e.label}`);
        if (a?.side === 'foe') c.view.lungeFoe(a.key);
        const sk = e.skill ? skillDef(e.skill) : null;
        if (sk && (sk.kind === 'mag' || sk.kind === 'debuff')) audio.play('magic');
        await sleep(380 / sp());
        break;
      }
      case 'dmg': {
        if (!f) break;
        f.hp = Math.max(0, f.hp - e.amount);
        const p = c.pos(e.target);
        floatText(c.el, p.x, p.y, e.crit ? `${e.amount} !` : String(e.amount), e.crit ? 'crit' : e.weak ? 'weak' : '');
        if (e.absorbed > 0) floatText(c.el, p.x + 30, p.y - 20, `(${e.absorbed} absorbés)`, 'miss');
        if (f.side === 'foe') c.view.hitFoe(f.key);
        else c.view.shake();
        audio.play(e.crit ? 'crit' : 'hit');
        c.refresh();
        await sleep(260 / sp());
        break;
      }
      case 'heal': {
        if (!f) break;
        f.hp = Math.min(f.maxHp, f.hp + e.amount);
        const p = c.pos(e.target);
        floatText(c.el, p.x, p.y, `+${e.amount}`, 'heal');
        audio.play('heal');
        c.refresh();
        await sleep(220 / sp());
        break;
      }
      case 'mp': {
        if (!f) break;
        f.mp = Math.max(0, Math.min(f.maxMp, f.mp + e.amount));
        const p = c.pos(e.target);
        floatText(c.el, p.x, p.y, `${e.amount > 0 ? '+' : ''}${e.amount} FE`, 'mp');
        c.refresh();
        await sleep(160 / sp());
        break;
      }
      case 'miss': {
        const p = c.pos(e.target);
        floatText(c.el, p.x, p.y, 'Raté', 'miss');
        audio.play('miss');
        await sleep(220 / sp());
        break;
      }
      case 'status':
        if (f && e.on) {
          const p = c.pos(e.target);
          floatText(c.el, p.x, p.y - 26, e.status, 'miss');
        }
        break;
      case 'ko':
        if (f) {
          f.hp = 0;
          if (f.side === 'foe') c.view.killFoe(f.key);
          audio.play('ko');
          c.say(`${f.name} ${f.side === 'foe' ? 'est vaincu' : 'tombe'} !`);
          c.refresh();
          await sleep(420 / sp());
        }
        break;
      case 'revive':
        if (f) {
          // le soin qui suit toujours la relève porte les PV : on repart de zéro
          f.hp = 0;
          audio.play('heal');
          c.refresh();
        }
        break;
      case 'text':
        c.say(e.msg);
        await sleep(420 / sp());
        break;
      case 'flee':
        c.say(e.ok ? 'Vous prenez la fuite !' : 'Impossible de fuir !');
        await sleep(500 / sp());
        break;
      case 'gold':
        c.say(`${e.amount} pièces d’or volées.`);
        audio.play('coin');
        await sleep(300 / sp());
        break;
      case 'end':
        break;
    }
  }
}
