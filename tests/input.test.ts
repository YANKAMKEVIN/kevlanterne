import { describe, expect, it } from 'vitest';
import { actionForKey, actionForSwipe, swipeAllowed } from '../src/game/input';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/game/settings';
import { memoryStore } from '../src/core/save';

describe('commandes', () => {
  it('ZQSD et WASD (touches physiques), flèches', () => {
    expect(actionForKey({ code: 'KeyW', key: 'z' })).toBe('fwd');
    expect(actionForKey({ code: 'KeyS', key: 's' })).toBe('back');
    expect(actionForKey({ code: 'KeyQ', key: 'a' })).toBe('turnL');
    expect(actionForKey({ code: 'ArrowRight', key: 'ArrowRight' })).toBe('turnR');
    expect(actionForKey({ code: 'KeyM', key: ',' })).toBe('map');
    expect(actionForKey({ code: 'KeyP', key: 'p' })).toBeNull();
  });
  it('gestes tactiles', () => {
    expect(actionForSwipe(0, -80)).toBe('fwd');
    expect(actionForSwipe(0, 80)).toBe('back');
    expect(actionForSwipe(80, 5)).toBe('turnL');
    expect(actionForSwipe(-80, 5)).toBe('turnR');
    expect(actionForSwipe(5, 5)).toBeNull();
  });
});

describe('réglages', () => {
  it('valeurs par défaut et aller-retour', () => {
    const st = memoryStore();
    expect(loadSettings(st)).toEqual(DEFAULT_SETTINGS);
    saveSettings(st, { ...DEFAULT_SETTINGS, sfx: 0.2, quality: 'basse' });
    expect(loadSettings(st)).toMatchObject({ sfx: 0.2, quality: 'basse' });
  });
  it('résiste aux réglages corrompus', () => {
    const st = memoryStore();
    st.setItem('kevlanterne.settings', '{"sfx":"fort","quality":"ultra","battleSpeed":99}');
    const s = loadSettings(st);
    expect(s.sfx).toBe(DEFAULT_SETTINGS.sfx);
    expect(s.quality).toBe('auto');
    expect(s.battleSpeed).toBe(4);
    st.setItem('kevlanterne.settings', 'pas du json');
    expect(loadSettings(st)).toEqual(DEFAULT_SETTINGS);
  });
});

describe('gestes sur la vue 3D', () => {
  const at = (hit: string | null) => ({ closest: (sel: string) => (hit && sel.split(', ').includes(hit) ? {} : null) }) as unknown as EventTarget;
  it('un balayage commencé sur la vue (ou un calque transparent) compte', () => {
    expect(swipeAllowed(at(null))).toBe(true);
    expect(swipeAllowed(null)).toBe(true);
  });
  it('un geste commencé sur un bouton, un panneau ou une fenêtre est ignoré', () => {
    for (const sel of ['button', '.panel', '.overlay', '.dpad', '.story']) expect(swipeAllowed(at(sel))).toBe(false);
  });
});
