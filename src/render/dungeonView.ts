import * as THREE from 'three';
import { progressOf, type Floor } from '../core/floor';
import type { GameState } from '../core/types';
import { monster } from '../data/monsters';
import { buildDynamic } from './dynamicBuild';
import { nearestEmitters, type Emitter } from './lighting';
import { monsterCanvas } from './monsterArt';
import { glow, H } from './props';
import type { Quality } from './quality';
import { disposeTree } from './shared';
import { spriteOf, zoneMaterials } from './surfaces';
import { STYLES, type ZoneStyle } from './textures';
import { buildWorld } from './worldBuild';

const yawOf = (dir: number): number => -dir * (Math.PI / 2);
const EYE = 0.55;
const BACK = 0.28;

interface Anim {
  from: THREE.Vector3;
  to: THREE.Vector3;
  yaw0: number;
  yaw1: number;
  t: number;
  dur: number;
}

/**
 * Vue subjective du donjon : géométrie fusionnée par matériau, lanterne
 * dynamique attachée à la caméra, décor de zone et objets interactifs.
 */
export class DungeonView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(72, 1, 0.05, 40);
  private lantern = new THREE.PointLight('#ffd59a', 3, 7, 1.6);
  private fill = new THREE.HemisphereLight('#2c4556', '#000000', 0.25);
  private propLights: THREE.PointLight[] = [];
  private world = new THREE.Group();
  private dynamic = new THREE.Group();
  readonly battle = new THREE.Group();
  private dust: THREE.Points;
  private style: ZoneStyle = STYLES[1] as ZoneStyle;
  private floorId = -1;
  private sig = '';
  private anim: Anim | null = null;
  private yaw = 0;
  private pos = new THREE.Vector3();
  private bumpT = 0;
  private shakeT = 0;
  private time = 0;
  private doors: THREE.Group[] = [];
  private worldEmitters: Emitter[] = [];
  private emitters: Emitter[] = [];
  private near: Emitter[] = [];
  private nearD: number[] = [];
  private animated: THREE.Object3D[] = [];
  private tmpV = new THREE.Vector3();
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private screenOut = { x: 0, y: 0, top: 0, visible: false };
  private lueur = 1;
  private inDark = false;
  private player = { x: 0, y: 0 };
  private foes = new Map<string, { sprite: THREE.Sprite; base: THREE.Vector3; flash: number; dying: number; lunge: number; size: number }>();

  constructor(canvas: HTMLCanvasElement, readonly quality: Quality) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(quality.pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.add(this.world, this.dynamic, this.battle, this.fill);
    this.camera.add(this.lantern);
    this.lantern.position.set(0.18, -0.08, -0.1);
    this.scene.add(this.camera);
    for (let i = 0; i < quality.propLights; i++) {
      const l = new THREE.PointLight('#ffb347', 0, 3.2, 1.8);
      this.propLights.push(l);
      this.scene.add(l);
    }
    // poussière en suspension dans la lumière de la lanterne
    const n = quality.particles;
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      p[i * 3] = (Math.random() - 0.5) * 3;
      p[i * 3 + 1] = Math.random() * H;
      p[i * 3 + 2] = (Math.random() - 0.5) * 3;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.018, map: glow('#ffe2b0'), color: '#ffe2b0', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(this.dust);
  }

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.fov = this.camera.aspect < 0.8 ? 84 : 72;
    this.camera.updateProjectionMatrix();
  }

  /** Construit (ou reconstruit si l’état a changé) la géométrie de l’étage. */
  sync(s: GameState, f: Floor): void {
    const p = progressOf(s, f);
    const sig = `${f.id}|${p.opened.length}|${p.levers.length}|${p.chests.length}|${p.fixed.length}|${p.pickups.length}|${p.fountains.length}|${s.party.some((h) => h.cls === 'rodeuse' && h.hp > 0)}`;
    if (sig === this.sig) return;
    const rebuildWorld = f.id !== this.floorId || this.sig.split('|')[1] !== String(p.opened.length);
    this.sig = sig;
    if (f.id !== this.floorId) {
      this.floorId = f.id;
      this.style = STYLES[f.zone] ?? (STYLES[1] as ZoneStyle);
      this.applyZone();
    }
    const mats = zoneMaterials(this.style);
    if (rebuildWorld) {
      disposeTree(this.world);
      this.worldEmitters = buildWorld(this.world, s, f, mats, this.style, this.quality.decor);
    }
    disposeTree(this.dynamic);
    const dyn = buildDynamic(this.dynamic, s, f, mats, this.style);
    this.doors = [...dyn.doors.values()];
    this.emitters = [...this.worldEmitters, ...dyn.emitters];
    this.animated.length = 0;
    this.dynamic.traverse((o) => {
      if (o.userData.float || o.userData.spin || o.userData.idle) this.animated.push(o);
    });
  }

  /** Brouillard, fond et teintes de lumière de la zone. */
  private applyZone(): void {
    const st = this.style;
    this.scene.fog = new THREE.FogExp2(st.fogColor, st.fog);
    this.scene.background = new THREE.Color(st.fogColor);
    this.fill.color.set(st.ambient);
    this.lantern.color.set(st.lantern);
  }

  /** Nombre de sources lumineuses connues (diagnostic, tests navigateur). */
  get emitterCount(): number {
    return this.emitters.length;
  }

  /** Place la caméra sur une case, avec animation optionnelle. */
  setPose(x: number, y: number, dir: number, animate: boolean, dur = 0.18): void {
    this.player = { x, y };
    const to = new THREE.Vector3(x + Math.sin(yawOf(dir)) * BACK, EYE, y + Math.cos(yawOf(dir)) * BACK);
    let yaw1 = yawOf(dir);
    if (!animate) {
      this.anim = null;
      this.pos.copy(to);
      this.yaw = yaw1;
      return;
    }
    while (yaw1 - this.yaw > Math.PI) yaw1 -= Math.PI * 2;
    while (yaw1 - this.yaw < -Math.PI) yaw1 += Math.PI * 2;
    this.anim = { from: this.pos.clone(), to, yaw0: this.yaw, yaw1, t: 0, dur };
  }

  get animating(): boolean {
    return !!this.anim;
  }

  bump(): void {
    this.bumpT = 0.22;
  }

  shake(): void {
    this.shakeT = 0.35;
  }

  setLight(lueurRatio: number, dark: boolean): void {
    this.lueur = lueurRatio;
    this.inDark = dark;
  }

  /* ---------------------------- combat ---------------------------- */

  showFoes(foes: { key: string; id: string; row: string }[]): void {
    this.clearFoes();
    const front = foes.filter((f) => f.row === 'front');
    const back = foes.filter((f) => f.row !== 'front');
    const place = (list: typeof foes, dist: number, spread: number, lift: number) => {
      list.forEach((f, i) => {
        const m = monster(f.id);
        const size = 0.72 * m.size;
        const sp = spriteOf(monsterCanvas(f.id), size);
        (sp.material as THREE.SpriteMaterial).depthTest = false;
        (sp.material as THREE.SpriteMaterial).fog = false;
        const lateral = (i - (list.length - 1) / 2) * spread;
        const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const base = this.pos.clone().setY(0).add(fwd.multiplyScalar(dist)).add(right.multiplyScalar(lateral));
        base.y = size * 0.5 + lift;
        sp.position.copy(base);
        sp.renderOrder = 20 - Math.round(dist * 4);
        this.battle.add(sp);
        this.foes.set(f.key, { sprite: sp, base, flash: 0, dying: 0, lunge: 0, size });
      });
    };
    // en portrait, les commandes occupent le bas de l’écran : on remonte les monstres
    const up = this.camera.aspect < 0.8 ? 0.26 : 0;
    place(back, 1.5, this.camera.aspect < 0.8 ? 0.5 : 0.66, 0.08 + up);
    place(front, 1.05, this.camera.aspect < 0.8 ? 0.44 : 0.56, up);
  }

  clearFoes(): void {
    for (const f of this.foes.values()) {
      this.battle.remove(f.sprite);
      (f.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.foes.clear();
  }

  hitFoe(key: string): void {
    const f = this.foes.get(key);
    if (f) f.flash = 0.3;
  }
  killFoe(key: string): void {
    const f = this.foes.get(key);
    if (f) f.dying = 0.001;
  }
  lungeFoe(key: string): void {
    const f = this.foes.get(key);
    if (f) f.lunge = 0.35;
  }

  /**
   * Coordonnées écran (px CSS) d’un monstre pour les étiquettes. Appelé à
   * chaque image : le résultat est un objet réutilisé, à lire tout de suite.
   */
  foeScreen(key: string, w: number, h: number): { x: number; y: number; top: number; visible: boolean } | null {
    const f = this.foes.get(key);
    if (!f) return null;
    const v = this.tmpA.copy(f.base).project(this.camera);
    const top = this.tmpB.copy(f.base).setY(f.base.y + f.size * 0.5).project(this.camera);
    const o = this.screenOut;
    o.x = ((v.x + 1) / 2) * w;
    o.y = ((1 - v.y) / 2) * h;
    o.top = ((1 - top.y) / 2) * h;
    o.visible = f.dying === 0;
    return o;
  }

  /* ---------------------------- boucle ---------------------------- */

  frame(dt: number): void {
    this.time += dt;
    if (this.anim) {
      const a = this.anim;
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.pos.lerpVectors(a.from, a.to, e);
      this.yaw = a.yaw0 + (a.yaw1 - a.yaw0) * e;
      if (k >= 1) this.anim = null;
    }
    const cam = this.camera;
    cam.position.copy(this.pos);
    const moving = this.anim ? Math.sin((this.anim.t / this.anim.dur) * Math.PI) : 0;
    cam.position.y += moving * 0.018 + Math.sin(this.time * 1.4) * 0.004;
    if (this.bumpT > 0) {
      this.bumpT -= dt;
      const b = Math.sin((this.bumpT / 0.22) * Math.PI) * 0.05;
      cam.position.x -= Math.sin(this.yaw) * b;
      cam.position.z -= Math.cos(this.yaw) * b;
    }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      cam.position.x += (Math.random() - 0.5) * this.shakeT * 0.08;
      cam.position.y += (Math.random() - 0.5) * this.shakeT * 0.08;
    }
    cam.rotation.set(0, this.yaw, 0, 'YXZ');
    // lanterne : portée et vacillement selon la lueur restante
    const flicker = 1 + Math.sin(this.time * 11) * 0.03 + Math.sin(this.time * 23.7) * 0.025 + (Math.random() - 0.5) * 0.03;
    const r = this.inDark ? 0.25 : this.lueur;
    this.lantern.distance = 2 + r * 4.6;
    this.lantern.intensity = (0.5 + r * 1.5) * flicker * (this.inDark ? 0.6 : 1);
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = this.style.fog * (1.35 - r * 0.45) * (this.inDark ? 1.6 : 1);
    this.fill.intensity = 0.18 + r * 0.12;
    // lumières d’accessoires : les plus proches émetteurs (sans allocation)
    const n = nearestEmitters(this.emitters, this.pos.x, this.pos.y, this.pos.z, this.propLights.length, 36, this.near, this.nearD);
    for (let i = 0; i < this.propLights.length; i++) {
      const l = this.propLights[i] as THREE.PointLight;
      const e = i < n ? this.near[i] : undefined;
      if (!e) {
        l.intensity = 0;
        continue;
      }
      l.position.set(e.x, e.y, e.z);
      l.color.set(e.color);
      l.intensity = e.power * (0.85 + Math.sin(this.time * 7 + i) * 0.15);
    }
    // portes : ouvertes quand on est dessus ou juste à côté
    for (const d of this.doors) {
      const close = Math.abs((d.userData.cx as number) - this.player.x) + Math.abs((d.userData.cy as number) - this.player.y) <= 1;
      const pv = d.userData.pivot as THREE.Group;
      const target = close && !d.userData.locked ? -1.5 : 0;
      pv.rotation.y += (target - pv.rotation.y) * Math.min(1, dt * 8);
    }
    for (const o of this.animated) {
      if (o.userData.float) o.position.y = 0.5 + Math.sin(this.time * 2) * 0.05;
      if (o.userData.spin) (o.userData.spin as THREE.Object3D).rotation.z += dt * 0.8;
      if (o.userData.idle) (o.userData.idle as THREE.Object3D).position.y = (o.userData.idle as THREE.Sprite).scale.y * 0.5 + Math.sin(this.time * 1.6) * 0.02;
    }
    // combat
    for (const [key, f] of this.foes) {
      const mat = f.sprite.material as THREE.SpriteMaterial;
      const bob = Math.sin(this.time * 2 + key.length) * 0.015;
      const fwd = this.tmpV.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      f.sprite.position.copy(f.base).add(fwd.multiplyScalar(Math.sin(Math.max(0, f.lunge) / 0.35 * Math.PI) * 0.35));
      f.sprite.position.y += bob;
      if (f.lunge > 0) f.lunge -= dt;
      if (f.flash > 0) {
        f.flash -= dt;
        mat.color.setRGB(1.8, 0.5, 0.4);
      } else mat.color.setRGB(0.55 + this.lueur * 0.45, 0.55 + this.lueur * 0.45, 0.55 + this.lueur * 0.45);
      if (f.dying > 0) {
        f.dying += dt;
        mat.opacity = Math.max(0, 1 - f.dying / 0.7);
        f.sprite.scale.setScalar(f.size * (1 + f.dying * 0.4));
        mat.color.setRGB(1.5, 1.2, 0.9);
      }
    }
    // poussière qui suit la caméra
    this.dust.position.set(this.pos.x, 0, this.pos.z);
    this.dust.rotation.y = this.time * 0.02;
    this.renderer.render(this.scene, cam);
  }

  dispose(): void {
    disposeTree(this.world);
    disposeTree(this.dynamic);
    this.clearFoes();
    this.dust.geometry.dispose();
    (this.dust.material as THREE.Material).dispose();
    this.renderer.dispose();
  }
}
