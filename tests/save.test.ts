import { describe, expect, it } from 'vitest';
import { backupKey, checksum, decode, encode, memoryStore, readSlot, SAVE_VERSION, slotKey, writeSlot, deleteSlot } from '../src/core/save';
import { enterFloor } from '../src/core/explore';
import { runBot } from '../src/core/bot';
import { game } from './helpers';

describe('sauvegarde', () => {
  it('aller-retour fidèle', () => {
    const s = game(12);
    enterFloor(s, 1);
    runBot(s, { maxActions: 600 });
    const back = decode(encode(s, 123)).game;
    expect(back).toEqual(s);
  });
  it('porte la version actuelle et une somme de contrôle', () => {
    const env = JSON.parse(encode(game(), 1));
    expect(env.v).toBe(SAVE_VERSION);
    expect(env.sum).toBe(checksum(JSON.stringify(env.data)));
  });
  it('rejette une sauvegarde altérée', () => {
    const raw = encode(game(), 1).replace('"gold":120', '"gold":999999');
    expect(() => decode(raw)).toThrow();
  });
  it('rejette le JSON invalide et les versions futures', () => {
    expect(() => decode('{{{')).toThrow();
    expect(() => decode(JSON.stringify({ data: { version: 99, game: {} } }))).toThrow();
  });
  it('migre une sauvegarde v1', () => {
    const s = game(4);
    const g = JSON.parse(JSON.stringify(s));
    g.lantern = 77;
    g.bounties = { active: [], done: ['saumurier2'] };
    delete g.paid;
    delete g.shop;
    delete g.abyssSeed;
    const raw = JSON.stringify({ data: { version: 1, savedAt: 5, game: g } });
    const out = decode(raw).game;
    expect(out.lantern.lueur).toBe(77);
    expect(out.paid).toEqual(['saumurier2']);
    expect(out.shop).toEqual([]);
    expect(typeof out.abyssSeed).toBe('number');
  });
  it('assainit les valeurs aberrantes', () => {
    const s = game();
    const g = JSON.parse(JSON.stringify(s));
    g.gold = -50;
    g.party[0].level = 9999;
    g.party[0].name = 'x'.repeat(500);
    const out = decode(JSON.stringify({ data: { version: 2, game: g } })).game;
    expect(out.gold).toBeGreaterThanOrEqual(0);
    expect(out.party[0]?.level).toBeLessThanOrEqual(50);
    expect(out.party[0]?.name.length).toBeLessThanOrEqual(40);
  });
  it('emplacements : copie de secours en cas de corruption', () => {
    const st = memoryStore();
    const s = game();
    writeSlot(st, 0, s, 1);
    s.gold = 777;
    writeSlot(st, 0, s, 2);
    expect(st.getItem(backupKey(0))).not.toBeNull();
    st.setItem(slotKey(0), '{corrompu');
    const info = readSlot(st, 0);
    expect(info.restored).toBe(true);
    expect(info.file?.game.gold).toBe(120);
  });
  it('emplacement vide et suppression', () => {
    const st = memoryStore();
    expect(readSlot(st, 2).file).toBeNull();
    writeSlot(st, 2, game());
    deleteSlot(st, 2);
    expect(readSlot(st, 2).file).toBeNull();
  });
});
