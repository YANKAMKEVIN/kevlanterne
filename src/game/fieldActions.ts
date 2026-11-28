import { audio } from '../audio/audio';
import { examine, move, turn, useOil, type ExploreEvent, type MoveDir } from '../core/explore';
import { lanternCap } from '../core/state';
import type { GameState } from '../core/types';
import type { DungeonView } from '../render/dungeonView';
import type { Hud } from '../ui/hud';
import { mapModal } from '../ui/menus';
import { openParty } from '../ui/partyUi';
import type { Action } from './input';

export interface ActionCtx {
  s: GameState;
  view: DungeonView;
  hud: Hud;
  root: HTMLElement;
  /** Déplacements animés (réglage) : on attend la fin de l’animation. */
  smooth: boolean;
  handle(ev: ExploreEvent[]): void;
  afterField(): void;
}

/** Une commande du joueur dans le donjon (déplacement, fouille, carte, huile…). */
export function fieldAction(a: Action | 'examine', c: ActionCtx): void {
  const { s, view: v } = c;
  const pose = (animate: boolean, dur?: number) => {
    if (s.location.kind === 'dungeon') v.setPose(s.location.x, s.location.y, s.location.dir, animate, dur);
  };
  switch (a) {
    case 'fwd':
    case 'back':
    case 'left':
    case 'right': {
      if (v.animating && c.smooth) return;
      const ev = move(s, a as MoveDir);
      if (ev.some((e) => e.t === 'step')) pose(c.smooth);
      c.handle(ev);
      break;
    }
    case 'turnL':
    case 'turnR':
      if (v.animating && c.smooth) return;
      c.handle(turn(s, a === 'turnL' ? 'left' : 'right'));
      pose(c.smooth, 0.16);
      break;
    case 'use':
    case 'examine':
      c.handle(examine(s));
      break;
    case 'map':
      mapModal(c.root, s, () => {});
      break;
    case 'party':
      openParty(c.root, s, 0, () => c.afterField());
      break;
    case 'oil':
      if (s.lantern.lueur >= lanternCap(s)) c.hud.log('La lanterne est déjà pleine.');
      else if (useOil(s)) {
        c.hud.log('Vous versez de l’huile dans la lanterne. La flamme reprend.', 'good');
        audio.play('heal');
      } else c.hud.log('Plus d’huile !', 'bad');
      c.hud.update(s);
      break;
    default:
      break;
  }
}
