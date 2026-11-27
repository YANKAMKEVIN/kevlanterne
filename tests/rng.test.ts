import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { rngOf } from '../src/core/state';
import { game } from './helpers';

describe('Rng', () => {
  it('est déterministe pour une graine donnée', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('reste dans [0, 1)', () => {
    const r = new Rng(3);
    for (let i = 0; i < 5000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  it('int couvre les bornes incluses', () => {
    const r = new Rng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(r.int(2, 5));
    expect([...seen].sort()).toEqual([2, 3, 4, 5]);
  });
  it('weighted respecte les poids nuls', () => {
    const r = new Rng(5);
    for (let i = 0; i < 500; i++) expect(r.weighted(['a', 'b'], [1, 0])).toBe('a');
  });
  it('chance(0) et chance(1)', () => {
    const r = new Rng(1);
    expect(r.chance(0)).toBe(false);
    expect(r.chance(1)).toBe(true);
  });
  it('hashSeed est stable et différencie', () => {
    expect(hashSeed('abc')).toBe(hashSeed('abc'));
    expect(hashSeed('abc')).not.toBe(hashSeed('abd'));
  });
  it('le générateur de la partie écrit son état dans la sauvegarde', () => {
    const s = game(11);
    const before = s.rng;
    rngOf(s).next();
    expect(s.rng).not.toBe(before);
  });
});
