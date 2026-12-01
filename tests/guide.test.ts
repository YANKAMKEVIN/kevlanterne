import { describe, expect, it } from 'vitest';
import { descendTo, move, turn } from '../src/core/explore';
import { blockAt, getFloor } from '../src/core/floor';
import { GUIDE_FLAG, guideHint, guideTarget, settleGuide } from '../src/core/guide';
import { decode, encode, migrate } from '../src/core/save';
import { DIR_DX, DIR_DY } from '../src/core/types';
import { game } from './helpers';

const inPuits = (seed = 1) => {
  const s = game(seed);
  descendTo(s, { floor: 1, x: -1, y: -1 });
  return s;
};
const wallAhead = (s: ReturnType<typeof game>): boolean => {
  if (s.location.kind !== 'dungeon') return false;
  const { x, y, dir, floor } = s.location;
  return !!blockAt(s, getFloor(floor, s.abyssSeed), x + (DIR_DX[dir] ?? 0), y + (DIR_DY[dir] ?? 0));
};

describe('premier geste guidé', () => {
  it('rien à Morne : la main attend le Puits', () => {
    expect(guideTarget(game())).toBeNull();
  });

  it('au premier étage, la main montre « avancer », ou « pivoter » face à un mur', () => {
    const s = inPuits();
    expect(guideTarget(s)).toBe(wallAhead(s) ? 'turnR' : 'fwd');
    for (let i = 0; i < 4; i++) {
      turn(s, 'right');
      expect(guideTarget(s)).toBe(wallAhead(s) ? 'turnR' : 'fwd');
    }
  });

  it('pivoter ne suffit pas ; le premier pas termine le guidage, une fois pour toutes', () => {
    const s = inPuits();
    turn(s, 'right');
    expect(settleGuide(s)).toBe(false);
    expect(guideTarget(s)).not.toBeNull();
    for (let i = 0; i < 4 && s.stats.steps === 0; i++) {
      if (wallAhead(s)) turn(s, 'right');
      else move(s, 'fwd');
    }
    expect(s.stats.steps).toBe(1);
    expect(settleGuide(s)).toBe(true);
    expect(s.flags[GUIDE_FLAG]).toBe(true);
    expect(guideTarget(s)).toBeNull();
    expect(settleGuide(s)).toBe(false);
  });

  it('le drapeau suffit, même sans pas compté, et il survit à la sauvegarde', () => {
    const s = inPuits();
    s.flags[GUIDE_FLAG] = true;
    expect(guideTarget(s)).toBeNull();
    const back = decode(encode(s)).game;
    expect(back.flags[GUIDE_FLAG]).toBe(true);
    expect(guideTarget(back)).toBeNull();
  });

  it('une consigne au toucher et son équivalent au clavier', () => {
    expect(guideHint('fwd').touch).toContain('▲');
    expect(guideHint('fwd').keys).toMatch(/Z/);
    expect(guideHint('turnR').touch).toContain('↻');
  });
});

describe('migration v2 → v3 (drapeau du premier geste)', () => {
  const v2 = (steps: number) => {
    const g = JSON.parse(JSON.stringify(inPuits())) as Record<string, unknown> & { stats: { steps: number }; flags: Record<string, boolean> };
    g.stats.steps = steps;
    g.flags = {};
    return g;
  };

  it('une partie où l’équipe a déjà marché ne revoit jamais la main', () => {
    const out = decode(JSON.stringify({ data: { version: 2, savedAt: 1, game: v2(40) } })).game;
    expect(out.flags[GUIDE_FLAG]).toBe(true);
    expect(guideTarget(out)).toBeNull();
  });

  it('une partie sans aucun pas garde le guidage', () => {
    const out = decode(JSON.stringify({ data: { version: 2, savedAt: 1, game: v2(0) } })).game;
    expect(out.flags[GUIDE_FLAG]).toBeUndefined();
    expect(guideTarget(out)).not.toBeNull();
  });

  it('les migrations s’enchaînent de v1 jusqu’à la version courante sans toucher l’original', () => {
    const input = { version: 2, savedAt: 1, game: v2(3) };
    const before = JSON.stringify(input);
    expect(migrate(input)).toMatchObject({ version: 3 });
    expect(JSON.stringify(input)).toBe(before);
  });
});
