import { audio, type Sfx } from '../audio/audio';
import type { ExploreEvent } from '../core/explore';
import { getFloor } from '../core/floor';
import type { GameState } from '../core/types';
import type { DungeonView } from '../render/dungeonView';
import { banner } from '../ui/dom';
import type { Hud } from '../ui/hud';

/** Ce dont les effets d’exploration ont besoin côté application. */
export interface FieldCtx {
  s: GameState;
  view: DungeonView;
  hud: Hud;
  layer: HTMLElement;
  autosave(): void;
  goTown(msgs: string[]): void;
  /** Événement qui ouvrira une fenêtre (coffre, note, marchand, combat). */
  defer(e: ExploreEvent): void;
}

/** Bruitage simple associé à un événement (null : rien, ou traité à part). */
export function sfxOf(e: ExploreEvent): Sfx | null {
  switch (e.t) {
    case 'bump':
      return 'bump';
    case 'step':
      return 'step';
    case 'turn':
      return 'turn';
    case 'door':
    case 'lever':
    case 'secret':
      return 'door';
    case 'chest':
      return 'chest';
    case 'teleport':
      return 'magic';
    case 'shrine':
      return 'shrine';
    case 'fountain':
      return 'heal';
    case 'key':
      return 'coin';
    case 'trap':
      return e.avoided ? null : 'trap';
    default:
      return null;
  }
}

/** Les événements qui ouvrent une fenêtre, traités après le pas. */
export const DEFERRED: ReadonlySet<ExploreEvent['t']> = new Set(['chest', 'note', 'merchant', 'battle']);

/**
 * Applique, dans l’ordre, les effets visuels et sonores des événements
 * d’exploration. Renvoie false si l’équipe a quitté le donjon (retour en ville).
 */
export function applyFieldEvents(ev: readonly ExploreEvent[], c: FieldCtx): boolean {
  const { s, view: v, hud } = c;
  const pose = (animate: boolean, dur?: number) => {
    if (s.location.kind === 'dungeon') v.setPose(s.location.x, s.location.y, s.location.dir, animate, dur);
  };
  for (const e of ev) {
    const sfx = sfxOf(e);
    if (sfx) audio.play(sfx);
    if (DEFERRED.has(e.t)) c.defer(e);
    switch (e.t) {
      case 'msg':
        hud.log(e.text, e.tone);
        break;
      case 'bump':
        v.bump();
        break;
      case 'trap':
        if (!e.avoided) v.shake();
        break;
      case 'floor': {
        const f = getFloor(e.floor, s.abyssSeed);
        audio.play('stairs');
        v.sync(s, f);
        pose(false);
        audio.ambience(f.zone);
        banner(c.layer, f.def.name);
        hud.clearLog();
        c.autosave();
        break;
      }
      case 'town':
        c.goTown([]);
        return false;
      case 'teleport':
        pose(false);
        break;
      case 'spin':
        pose(true, 0.5);
        break;
      case 'shrine':
        c.autosave();
        break;
      default:
        break;
    }
  }
  return true;
}
