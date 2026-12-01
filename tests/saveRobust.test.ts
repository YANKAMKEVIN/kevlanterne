import { describe, expect, it } from 'vitest';
import { runBot } from '../src/core/bot';
import { enterFloor } from '../src/core/explore';
import { Rng } from '../src/core/rng';
import { backupKey, decode, deleteSlot, encode, memoryStore, migrate, readSlot, SAVE_VERSION, slotKey, writeSlot, type Store } from '../src/core/save';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/game/settings';
import { game } from './helpers';

/** Stockage qui refuse tout (navigation privée stricte, cookies bloqués). */
const forbidden = (): Store => ({
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('SecurityError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
});

/** Stockage plein au-delà d’un certain volume. */
function quota(limit: number): Store & { data: Map<string, string> } {
  const m = memoryStore();
  const size = () => [...m.data.values()].reduce((a, v) => a + v.length, 0);
  return {
    ...m,
    setItem: (k, v) => {
      const prev = m.data.get(k)?.length ?? 0;
      if (size() - prev + v.length > limit) throw new Error('QuotaExceededError');
      m.data.set(k, v);
    },
  };
}

describe('sauvegarde : stockage hostile', () => {
  it('stockage interdit : lecture vide, suppression silencieuse, écriture qui lève', () => {
    const st = forbidden();
    expect(readSlot(st, 0)).toEqual({ slot: 0, file: null, restored: false });
    expect(() => deleteSlot(st, 0)).not.toThrow();
    expect(() => writeSlot(st, 0, game())).toThrow();
  });
  it('réglages : stockage interdit ou JSON corrompu → valeurs par défaut', () => {
    expect(loadSettings(forbidden())).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(forbidden(), DEFAULT_SETTINGS)).not.toThrow();
    const m = memoryStore();
    m.setItem('kevlanterne.settings', '{pas du json');
    expect(loadSettings(m)).toEqual(DEFAULT_SETTINGS);
    m.setItem('kevlanterne.settings', JSON.stringify({ quality: 'ultra', sfx: 9, music: -1, battleSpeed: 'vite', lastSlot: 7 }));
    const s = loadSettings(m);
    expect(s.quality).toBe('auto');
    expect(s.sfx).toBe(1);
    expect(s.music).toBe(0);
    expect(s.battleSpeed).toBe(1);
    expect(s.lastSlot).toBe(2);
  });
  it('stockage presque plein : la sauvegarde principale passe même si la copie de secours ne tient pas', () => {
    const one = encode(game(), 1).length;
    const st = quota(Math.round(one * 1.5));
    writeSlot(st, 0, game(), 1);
    const s = game();
    s.gold = 4242;
    writeSlot(st, 0, s, 2);
    expect(readSlot(st, 0).file?.game.gold).toBe(4242);
    expect(st.data.has(backupKey(0))).toBe(false);
  });
});

describe('sauvegarde : corruption', () => {
  const sample = (() => {
    const s = game(21);
    enterFloor(s, 1);
    runBot(s, { maxActions: 400 });
    return encode(s, 99);
  })();

  it('un fichier tronqué n’importe où ne fait jamais planter la lecture', () => {
    const rng = new Rng(3);
    for (let i = 0; i < 60; i++) {
      const st = memoryStore();
      st.setItem(slotKey(1), sample.slice(0, rng.int(0, sample.length - 1)));
      const info = readSlot(st, 1);
      // vide (chaîne vide) ou illisible, mais jamais d’exception
      expect(info.file).toBeNull();
    }
  });
  it('octets altérés : rejet par la somme de contrôle, repli sur la copie de secours', () => {
    const rng = new Rng(8);
    for (let i = 0; i < 40; i++) {
      const st = memoryStore();
      st.setItem(backupKey(0), sample);
      const pos = rng.int(20, sample.length - 20);
      const ch = sample[pos] === '1' ? '2' : '1';
      st.setItem(slotKey(0), sample.slice(0, pos) + ch + sample.slice(pos + 1));
      const info = readSlot(st, 0);
      if (info.file && !info.restored) {
        // l’altération est tombée hors des données (ex. espace) : le contenu reste identique
        expect(info.file).toEqual(decode(sample));
      } else {
        expect(info.restored).toBe(true);
        expect(info.file?.game).toEqual(decode(sample).game);
      }
    }
  });
  it('types inattendus partout : erreurs propres, jamais de TypeError', () => {
    const bad: unknown[] = [null, 0, 'texte', [], { data: null }, { data: [] }, { data: { version: 2 } }, { data: { version: 2, game: { party: 'x' } } }, { data: { version: '2', game: {} } }];
    for (const b of bad) {
      try {
        decode(JSON.stringify(b));
      } catch (e) {
        expect((e as Error).constructor.name).toBe('SaveError');
      }
    }
  });
  it('v1 sans partie : migration sans plantage, puis rejet propre (équipe absente)', () => {
    expect(migrate({ version: 1 })).toMatchObject({ version: SAVE_VERSION });
    expect(() => decode(JSON.stringify({ data: { version: 1 } }))).toThrow(/Équipe absente/);
  });
  it('la migration ne modifie pas l’objet d’origine et produit la version courante', () => {
    const g = JSON.parse(JSON.stringify(game(2)));
    g.lantern = 50;
    const input = { version: 1, savedAt: 3, game: g };
    const copy = JSON.parse(JSON.stringify(input));
    const out = migrate(input);
    expect(input).toEqual(copy);
    expect(out.version).toBe(SAVE_VERSION);
  });
  it('position impossible dans le donjon : retour en ville au chargement', () => {
    const s = game(1);
    enterFloor(s, 1);
    const g = JSON.parse(JSON.stringify(s));
    g.location = { kind: 'dungeon', floor: 1, x: 0, y: 0, dir: 0 };
    expect(decode(JSON.stringify({ data: { version: 2, game: g } })).game.location.kind).toBe('town');
    g.location = { kind: 'dungeon', floor: 105, x: 3, y: 3, dir: 0 };
    expect(decode(JSON.stringify({ data: { version: 2, game: g } })).game.location.kind).toBe('town');
  });
  it('identifiants d’objets dupliqués : rendus uniques', () => {
    const s = game(1);
    const g = JSON.parse(JSON.stringify(s));
    const it0 = g.party[0].equip.arme ?? Object.values(g.party[0].equip)[0];
    g.bag = [it0, it0, it0];
    const out = decode(JSON.stringify({ data: { version: 2, game: g } })).game;
    const uids = [...out.bag.map((i) => i.uid), ...out.party.flatMap((h) => Object.values(h.equip).filter(Boolean).map((i) => (i as { uid: number }).uid))];
    expect(new Set(uids).size).toBe(uids.length);
    expect(Math.max(...uids)).toBeLessThanOrEqual(out.nextUid);
  });
});
