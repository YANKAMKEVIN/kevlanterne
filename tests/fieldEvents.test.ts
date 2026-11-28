import { describe, expect, it, vi } from 'vitest';
import { enterFloor, type ExploreEvent } from '../src/core/explore';
import { applyFieldEvents, DEFERRED, sfxOf, type FieldCtx } from '../src/game/fieldEvents';
import type { DungeonView } from '../src/render/dungeonView';
import type { Hud } from '../src/ui/hud';
import { game } from './helpers';

function fakeCtx() {
  const s = game(1);
  enterFloor(s, 1);
  const view = { bump: vi.fn(), shake: vi.fn(), setPose: vi.fn(), sync: vi.fn() };
  const hud = { log: vi.fn(), clearLog: vi.fn() };
  const deferred: ExploreEvent[] = [];
  const c: FieldCtx = {
    s,
    view: view as unknown as DungeonView,
    hud: hud as unknown as Hud,
    layer: null as unknown as HTMLElement,
    autosave: vi.fn(),
    goTown: vi.fn(),
    defer: (e) => deferred.push(e),
  };
  return { c, view, hud, deferred };
}

describe('effets des événements d’exploration', () => {
  it('chaque bruitage correspond à son événement', () => {
    expect(sfxOf({ t: 'step' } as ExploreEvent)).toBe('step');
    expect(sfxOf({ t: 'bump' } as ExploreEvent)).toBe('bump');
    expect(sfxOf({ t: 'lever' } as ExploreEvent)).toBe('door');
    expect(sfxOf({ t: 'secret' } as ExploreEvent)).toBe('door');
    expect(sfxOf({ t: 'trap', avoided: true } as ExploreEvent)).toBeNull();
    expect(sfxOf({ t: 'trap', avoided: false } as ExploreEvent)).toBe('trap');
    expect(sfxOf({ t: 'msg', text: '', tone: 'info' } as ExploreEvent)).toBeNull();
  });
  it('messages au journal, choc contre un mur, piège secoue la vue', () => {
    const { c, view, hud } = fakeCtx();
    const ok = applyFieldEvents(
      [
        { t: 'msg', text: 'Bonjour', tone: 'lore' },
        { t: 'bump' },
        { t: 'trap', avoided: false },
        { t: 'trap', avoided: true },
      ] as ExploreEvent[],
      c,
    );
    expect(ok).toBe(true);
    expect(hud.log).toHaveBeenCalledWith('Bonjour', 'lore');
    expect(view.bump).toHaveBeenCalledTimes(1);
    expect(view.shake).toHaveBeenCalledTimes(1);
  });
  it('coffres, notes, marchands et combats sont différés, dans l’ordre', () => {
    const { c, deferred } = fakeCtx();
    const evs = [{ t: 'note', title: 'a', text: 'b' }, { t: 'step' }, { t: 'chest', items: [], gold: 1, shards: 0 }] as unknown as ExploreEvent[];
    applyFieldEvents(evs, c);
    expect(deferred.map((e) => e.t)).toEqual(['note', 'chest']);
    expect([...DEFERRED].sort()).toEqual(['battle', 'chest', 'merchant', 'note']);
  });
  it('retour en ville : on s’arrête là', () => {
    const { c, hud } = fakeCtx();
    const ok = applyFieldEvents([{ t: 'town' }, { t: 'msg', text: 'jamais', tone: 'info' }] as ExploreEvent[], c);
    expect(ok).toBe(false);
    expect(c.goTown).toHaveBeenCalled();
    expect(hud.log).not.toHaveBeenCalled();
  });
  it('téléporteur et pivot replacent la caméra ; autel sauvegarde', () => {
    const { c, view } = fakeCtx();
    applyFieldEvents([{ t: 'teleport' }, { t: 'spin' }, { t: 'shrine' }] as unknown as ExploreEvent[], c);
    expect(view.setPose).toHaveBeenCalledTimes(2);
    expect(view.setPose.mock.calls[0]?.[3]).toBe(false);
    expect(view.setPose.mock.calls[1]?.[3]).toBe(true);
    expect(c.autosave).toHaveBeenCalledTimes(1);
  });
});
