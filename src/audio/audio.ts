/** Sons synthétisés (WebAudio) : nappe d’ambiance par zone et bruitages. */

export type Sfx =
  | 'step'
  | 'bump'
  | 'door'
  | 'turn'
  | 'hit'
  | 'crit'
  | 'magic'
  | 'heal'
  | 'miss'
  | 'ko'
  | 'chest'
  | 'level'
  | 'win'
  | 'lose'
  | 'click'
  | 'shrine'
  | 'trap'
  | 'ambush'
  | 'coin'
  | 'stairs';

const ZONE_ROOTS = [0, 55, 49, 41.2, 58.3, 36.7];

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private drone: { nodes: AudioScheduledSourceNode[]; gain: GainNode } | null = null;
  private zone = -1;
  private noise: AudioBuffer | null = null;
  sfxVol = 0.8;
  musicVol = 0.55;

  /** Appli passée derrière (ou revenue) : le son s’arrête puis reprend où il en était. */
  sleep(on: boolean): void {
    if (!this.ctx) return;
    void (on ? this.ctx.suspend() : this.ctx.resume());
  }

  /** À appeler après un geste utilisateur (politique des navigateurs). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.musicBus = this.ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.applyVolumes();
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Volumes des réglages (0 à 1), appliqués tout de suite si le son est actif. */
  setVolumes(v: { sfx: number; music: number }): void {
    this.sfxVol = v.sfx;
    this.musicVol = v.music;
    this.applyVolumes();
  }

  applyVolumes(): void {
    if (this.sfxBus) this.sfxBus.gain.value = this.sfxVol;
    if (this.musicBus) this.musicBus.gain.value = this.musicVol * 0.5;
  }

  /** Nappe d’ambiance : quintes graves, souffle filtré, battements lents. */
  ambience(zone: number): void {
    if (!this.ctx || !this.musicBus || zone === this.zone) return;
    this.zone = zone;
    const ctx = this.ctx;
    if (this.drone) {
      const old = this.drone;
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.8);
      setTimeout(() => old.nodes.forEach((n) => n.stop()), 4000);
      this.drone = null;
    }
    if (zone <= 0) return;
    const root = ZONE_ROOTS[zone] ?? 50;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    filter.connect(gain);
    gain.connect(this.musicBus);
    const nodes: AudioScheduledSourceNode[] = [];
    const ratios = zone === 4 ? [1, 1.2, 1.5, 2.01] : zone === 3 ? [1, 1.498, 2, 2.996] : [1, 1.5, 2.003, 3.01];
    ratios.forEach((r, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'sine' : 'triangle';
      o.frequency.value = root * r;
      o.detune.value = (i - 1.5) * 6;
      const g = ctx.createGain();
      g.gain.value = 0.16 / (i + 1);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05 + i * 0.031;
      const lg = ctx.createGain();
      lg.gain.value = 0.06 / (i + 1);
      lfo.connect(lg);
      lg.connect(g.gain);
      o.connect(g);
      g.connect(filter);
      o.start();
      lfo.start();
      nodes.push(o, lfo);
    });
    if (this.noise) {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = zone === 2 ? 300 : zone === 3 ? 160 : 600;
      bp.Q.value = 0.6;
      const ng = ctx.createGain();
      ng.gain.value = 0.05;
      n.connect(bp);
      bp.connect(ng);
      ng.connect(gain);
      n.start();
      nodes.push(n);
    }
    this.drone = { nodes, gain };
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0): void {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(dur: number, freq: number, vol: number, q = 1, delay = 0, type: BiquadFilterType = 'bandpass'): void {
    if (!this.ctx || !this.sfxBus || !this.noise) return;
    const t = this.ctx.currentTime + delay;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    n.start(t, Math.random() * 0.5);
    n.stop(t + dur + 0.05);
  }

  play(s: Sfx): void {
    if (!this.ctx) return;
    switch (s) {
      case 'step':
        this.burst(0.09, 180 + Math.random() * 60, 0.35, 1.2);
        this.burst(0.05, 900, 0.06, 2, 0.02);
        break;
      case 'turn':
        this.burst(0.07, 400, 0.08, 1.5);
        break;
      case 'bump':
        this.tone(70, 0.18, 'sine', 0.5, 0.6);
        this.burst(0.08, 250, 0.2);
        break;
      case 'door':
        this.tone(110, 0.5, 'sawtooth', 0.06, 0.7);
        this.burst(0.4, 500, 0.12, 4);
        break;
      case 'stairs':
        for (let i = 0; i < 4; i++) this.burst(0.08, 200 - i * 20, 0.25, 1.2, i * 0.13);
        break;
      case 'hit':
        this.burst(0.12, 1200, 0.4, 0.8);
        this.tone(140, 0.12, 'square', 0.12, 0.5);
        break;
      case 'crit':
        this.burst(0.18, 2200, 0.5, 0.7);
        this.tone(220, 0.25, 'sawtooth', 0.14, 0.4);
        break;
      case 'magic':
        this.tone(660, 0.35, 'sine', 0.16, 1.8);
        this.tone(990, 0.3, 'triangle', 0.08, 1.5, 0.04);
        this.burst(0.3, 3000, 0.08, 3);
        break;
      case 'heal':
        [523, 659, 784].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.12, 1, i * 0.07));
        break;
      case 'miss':
        this.burst(0.15, 2500, 0.15, 4);
        break;
      case 'ko':
        this.tone(160, 0.6, 'sawtooth', 0.12, 0.3);
        break;
      case 'chest':
        this.tone(300, 0.1, 'square', 0.06);
        [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.1, 1, 0.1 + i * 0.06));
        break;
      case 'coin':
        this.tone(1568, 0.12, 'square', 0.05);
        this.tone(2093, 0.18, 'square', 0.05, 1, 0.06);
        break;
      case 'level':
        [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.12, 1, i * 0.09));
        break;
      case 'win':
        [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.12, 1, i * 0.12));
        break;
      case 'lose':
        [330, 294, 262, 196].forEach((f, i) => this.tone(f, 0.7, 'sawtooth', 0.07, 1, i * 0.25));
        break;
      case 'click':
        this.tone(880, 0.05, 'triangle', 0.06);
        break;
      case 'shrine':
        [262, 330, 392, 523].forEach((f) => this.tone(f, 1.6, 'sine', 0.07));
        this.burst(1.2, 4000, 0.05, 6);
        break;
      case 'trap':
        this.burst(0.25, 3000, 0.4, 1);
        this.tone(90, 0.3, 'square', 0.15, 0.5);
        break;
      case 'ambush':
        this.tone(98, 0.8, 'sawtooth', 0.12, 0.7);
        this.tone(104, 0.8, 'sawtooth', 0.12, 0.7);
        break;
    }
  }
}

export const audio = new Audio();
