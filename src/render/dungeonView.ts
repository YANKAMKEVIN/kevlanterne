import * as THREE from 'three';
import { blockAt, gateOpen, progressOf, tile, type Floor } from '../core/floor';
import type { GameState } from '../core/types';
import { cellKey } from '../core/types';
import { monster } from '../data/monsters';
import { monsterCanvas } from './monsterArt';
import { chestMesh, decorMesh, doorMesh, fountainMesh, gateMesh, glow, glowSprite, H, keyMesh, leverMesh, padMesh, runeMesh, shrineMesh, stairsMesh, steleMesh, trapMesh } from './props';
import { doorTexture, slabTextures, STYLES, wallTextures, type ZoneStyle } from './textures';
import { merchantCanvas } from './merchantArt';
import type { Quality } from './quality';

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
  private doors = new Map<string, THREE.Group>();
  private emitters: { pos: THREE.Vector3; color: string; power: number }[] = [];
  private lueur = 1;
  private inDark = false;
  private materials: { wall: THREE.MeshStandardMaterial; floor: THREE.MeshStandardMaterial; ceil: THREE.MeshStandardMaterial } | null = null;
  private doorTex = doorTexture();
  private player = { x: 0, y: 0 };
  private foes = new Map<string, { sprite: THREE.Sprite; base: THREE.Vector3; flash: number; dying: number; lunge: number; size: number }>();

  constructor(canvas: HTMLCanvasElement, private quality: Quality) {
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
      this.makeMaterials();
    }
    if (rebuildWorld) this.buildWorld(s, f);
    this.buildDynamic(s, f);
  }

  private makeMaterials(): void {
    const st = this.style;
    this.materials?.wall.dispose();
    this.materials?.floor.dispose();
    this.materials?.ceil.dispose();
    const w = wallTextures(st);
    const fl = slabTextures(st, false);
    const ce = slabTextures(st, true);
    this.materials = {
      wall: new THREE.MeshStandardMaterial({ map: w.map, normalMap: w.normal, roughness: 0.9, metalness: st.id === 3 ? 0.35 : 0.05, ...(w.emissive ? { emissiveMap: w.emissive, emissive: new THREE.Color(st.glow), emissiveIntensity: 0.45 } : {}) }),
      floor: new THREE.MeshStandardMaterial({ map: fl.map, normalMap: fl.normal, roughness: st.wet ? 0.35 : 0.85, metalness: st.wet ? 0.25 : 0.05 }),
      ceil: new THREE.MeshStandardMaterial({ map: ce.map, normalMap: ce.normal, roughness: 0.95 }),
    };
    this.scene.fog = new THREE.FogExp2(st.fogColor, st.fog);
    this.scene.background = new THREE.Color(st.fogColor);
    this.fill.color.set(st.ambient);
    this.lantern.color.set(st.lantern);
  }

  private buildWorld(s: GameState, f: Floor): void {
    disposeGroup(this.world);
    const mats = this.materials;
    if (!mats) return;
    const walls: number[] = [];
    const wallUv: number[] = [];
    const floors: number[] = [];
    const floorUv: number[] = [];
    const ceils: number[] = [];
    const ceilUv: number[] = [];
    const liquid: number[] = [];
    const solid = (x: number, y: number) => {
      const c = tile(f, x, y);
      return c === '#' || (c === 'S' && blockAt(s, f, x, y) === 'secret');
    };
    const quad = (arr: number[], uv: number[], a: number[], b: number[], c: number[], d: number[]) => {
      arr.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    };
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        if (solid(x, y)) continue;
        const c = tile(f, x, y);
        const x0 = x - 0.5;
        const x1 = x + 0.5;
        const z0 = y - 0.5;
        const z1 = y + 0.5;
        if (c === '~') {
          liquid.push(x0, -0.12, z1, x1, -0.12, z1, x1, -0.12, z0, x0, -0.12, z1, x1, -0.12, z0, x0, -0.12, z0);
        } else if (c !== '>') quad(floors, floorUv, [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]);
        if (c !== '<') quad(ceils, ceilUv, [x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1]);
        // murs vers les cases pleines voisines
        if (solid(x, y - 1)) quad(walls, wallUv, [x0, 0, z0], [x1, 0, z0], [x1, H, z0], [x0, H, z0]);
        if (solid(x, y + 1)) quad(walls, wallUv, [x1, 0, z1], [x0, 0, z1], [x0, H, z1], [x1, H, z1]);
        if (solid(x - 1, y)) quad(walls, wallUv, [x0, 0, z1], [x0, 0, z0], [x0, H, z0], [x0, H, z1]);
        if (solid(x + 1, y)) quad(walls, wallUv, [x1, 0, z0], [x1, 0, z1], [x1, H, z1], [x1, H, z0]);
      }
    const mesh = (pos: number[], uv: number[], mat: THREE.Material) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      this.world.add(new THREE.Mesh(g, mat));
    };
    mesh(walls, wallUv, mats.wall);
    mesh(floors, floorUv, mats.floor);
    mesh(ceils, ceilUv, mats.ceil);
    if (liquid.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(liquid, 3));
      g.computeVertexNormals();
      const lava = f.zone === 3;
      this.world.add(
        new THREE.Mesh(
          g,
          new THREE.MeshStandardMaterial({ color: lava ? '#ff5a1a' : '#0c2a33', emissive: lava ? '#ff4a10' : '#06303a', emissiveIntensity: lava ? 1.4 : 0.5, roughness: lava ? 0.6 : 0.05, metalness: lava ? 0 : 0.6 }),
        ),
      );
    }
    // décor de zone (déterministe)
    this.emitters = [];
    let count = 0;
    for (let y = 1; y < f.h - 1; y++)
      for (let x = 1; x < f.w - 1; x++) {
        const c = tile(f, x, y);
        if (!'.,D'.includes(c) || f.objects.has(cellKey(x, y))) continue;
        const nearWall = [solid(x + 1, y), solid(x - 1, y), solid(x, y + 1), solid(x, y - 1)];
        const h = (Math.sin(x * 91.7 + y * 37.3 + f.id * 11.1) * 9999) % 1;
        if (!nearWall.some(Boolean) || Math.abs(h) > 0.16 || count > this.quality.decor) continue;
        count += 1;
        const d = decorMesh(f.zone, this.style.glow, x * 31 + y);
        const side = nearWall.findIndex(Boolean);
        const off = 0.36;
        d.position.set(x + (side === 0 ? off : side === 1 ? -off : 0), 0, y + (side === 2 ? off : side === 3 ? -off : 0));
        this.world.add(d);
        this.emitters.push({ pos: new THREE.Vector3(d.position.x, 0.3, d.position.z), color: f.zone === 3 ? '#ff8a2f' : this.style.glow, power: f.zone === 3 ? 1.6 : 0.7 });
      }
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const c = tile(f, x, y);
        if (c === '~' && f.zone === 3) this.emitters.push({ pos: new THREE.Vector3(x, 0.1, y), color: '#ff5a1a', power: 1.2 });
      }
  }

  private buildDynamic(s: GameState, f: Floor): void {
    disposeGroup(this.dynamic);
    this.doors.clear();
    const p = progressOf(s, f);
    const mats = this.materials;
    const scout = s.party.some((h) => h.cls === 'rodeuse' && h.hp > 0);
    const add = (o: THREE.Object3D, x: number, y: number, rot = 0) => {
      o.position.x += x;
      o.position.z += y;
      o.rotation.y = rot;
      this.dynamic.add(o);
    };
    const axisRot = (x: number, y: number) => (blockAt(s, f, x - 1, y) === 'wall' && blockAt(s, f, x + 1, y) === 'wall' ? 0 : Math.PI / 2);
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const c = tile(f, x, y);
        const k = cellKey(x, y);
        if (c === '+' || c === 'L') {
          const locked = c === 'L' && !p.opened.includes(k);
          const d = doorMesh(this.doorTex, locked);
          d.userData.locked = locked;
          add(d, x, y, axisRot(x, y));
          this.doors.set(k, d);
        } else if (/[1-9]/.test(c)) {
          const g = gateMesh();
          if (gateOpen(f, p, c)) g.position.y = H * 0.92;
          add(g, x, y, axisRot(x, y));
        } else if (c === 'C') add(chestMesh(p.chests.includes(k), false), x, y, 0);
        else if (c === 'A') {
          add(shrineMesh(this.style.glow), x, y);
          this.emitters.push({ pos: new THREE.Vector3(x, 0.8, y), color: '#ffcf6b', power: 2.2 });
        } else if (c === 'F') {
          add(fountainMesh(!p.fountains.includes(k)), x, y);
          if (!p.fountains.includes(k)) this.emitters.push({ pos: new THREE.Vector3(x, 0.5, y), color: '#7fe6ff', power: 1.2 });
        } else if ((c === '<' || c === '>') && mats) add(stairsMesh(c === '>', mats.wall), x, y, this.stairRot(s, f, x, y));
        else if (c === 'T' && (p.opened.includes(k) || scout)) add(trapMesh(), x, y);
        else if (c === 'R') add(runeMesh(this.style.glow), x, y);
        const o = f.objects.get(k);
        if (!o) continue;
        const obj = o.obj;
        if (obj.kind === 'chest') add(chestMesh(p.chests.includes(k), true), x, y);
        else if (obj.kind === 'lever') add(leverMesh(p.levers.includes(k)), x, y, this.leverRot(s, f, x, y));
        else if (obj.kind === 'teleport') add(padMesh(this.style.glow), x, y);
        else if (obj.kind === 'note') add(steleMesh(this.style.glow), x, y, this.leverRot(s, f, x, y));
        else if (obj.kind === 'key' && !p.pickups.includes(k)) add(keyMesh(), x, y);
        else if (obj.kind === 'merchant') {
          const sp = spriteOf(merchantCanvas(), 0.9);
          sp.position.set(0, 0.45, 0);
          const lamp = glowSprite('#ffb347', 0.8, 0.6);
          lamp.position.set(0.2, 0.4, 0.05);
          const g = new THREE.Group();
          g.add(sp, lamp);
          add(g, x, y);
          this.emitters.push({ pos: new THREE.Vector3(x, 0.6, y), color: '#ffb347', power: 1.6 });
        } else if (obj.kind === 'fixed' && !p.fixed.includes(obj.id)) {
          const lead = obj.foes[0] ?? 'rat';
          const m = monster(lead);
          const sp = spriteOf(monsterCanvas(lead), 0.85 * m.size);
          sp.position.y = 0.42 * m.size;
          (sp.material as THREE.SpriteMaterial).color.set('#9a8f88');
          const g = new THREE.Group();
          g.add(sp);
          g.userData.idle = sp;
          add(g, x, y);
        }
      }
  }

  private stairRot(s: GameState, f: Floor, x: number, y: number): number {
    // l’escalier « regarde » vers la case ouverte voisine
    const dirs: [number, number, number][] = [
      [0, 1, 0],
      [1, 0, -Math.PI / 2],
      [0, -1, Math.PI],
      [-1, 0, Math.PI / 2],
    ];
    for (const [dx, dy, r] of dirs) if (!blockAt(s, f, x + dx, y + dy)) return r;
    return 0;
  }

  private leverRot(s: GameState, f: Floor, x: number, y: number): number {
    return this.stairRot(s, f, x, y);
  }

  /** Place la caméra sur une case, avec animation optionnelle. */
  setPose(x: number, y: number, dir: number, animate: boolean, dur = 0.18): void {
    this.player = { x, y };
    const back = new THREE.Vector3(Math.sin(yawOf(dir)) * BACK, 0, Math.cos(yawOf(dir)) * BACK);
    const to = new THREE.Vector3(x, EYE, y).add(back);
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

  /** Coordonnées écran (px CSS) d’un monstre pour les étiquettes. */
  foeScreen(key: string, w: number, h: number): { x: number; y: number; top: number; visible: boolean } | null {
    const f = this.foes.get(key);
    if (!f) return null;
    const v = f.base.clone();
    const top = f.base.clone().setY(f.base.y + f.size * 0.5);
    v.project(this.camera);
    top.project(this.camera);
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, top: ((1 - top.y) / 2) * h, visible: f.dying === 0 };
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
    // lumières d’accessoires : les plus proches émetteurs
    const near = this.emitters
      .map((e) => ({ e, d: e.pos.distanceToSquared(this.pos) }))
      .filter((x) => x.d < 36)
      .sort((a, b) => a.d - b.d)
      .slice(0, this.propLights.length);
    this.propLights.forEach((l, i) => {
      const n = near[i];
      if (!n) {
        l.intensity = 0;
        return;
      }
      l.position.copy(n.e.pos);
      l.color.set(n.e.color);
      l.intensity = n.e.power * (0.85 + Math.sin(this.time * 7 + i) * 0.15);
    });
    // portes : ouvertes quand on est dessus ou juste à côté
    for (const [k, d] of this.doors) {
      const [dx, dy] = k.split(',').map(Number) as [number, number];
      const close = Math.abs(dx - this.player.x) + Math.abs(dy - this.player.y) <= 1;
      const pv = d.userData.pivot as THREE.Group;
      const target = close && !d.userData.locked ? -1.5 : 0;
      pv.rotation.y += (target - pv.rotation.y) * Math.min(1, dt * 8);
    }
    this.dynamic.traverse((o) => {
      if (o.userData.float) o.position.y = 0.5 + Math.sin(this.time * 2) * 0.05;
      if (o.userData.spin) (o.userData.spin as THREE.Object3D).rotation.z += dt * 0.8;
      if (o.userData.idle) (o.userData.idle as THREE.Object3D).position.y = (o.userData.idle as THREE.Sprite).scale.y * 0.5 + Math.sin(this.time * 1.6) * 0.02;
    });
    // combat
    for (const [key, f] of this.foes) {
      const mat = f.sprite.material as THREE.SpriteMaterial;
      const bob = Math.sin(this.time * 2 + key.length) * 0.015;
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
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
    disposeGroup(this.world);
    disposeGroup(this.dynamic);
    this.clearFoes();
    this.renderer.dispose();
  }
}

function spriteOf(c: HTMLCanvasElement, size: number): THREE.Sprite {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: true });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}

function disposeGroup(g: THREE.Group): void {
  for (const c of [...g.children]) {
    g.remove(c);
    c.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
      }
    });
  }
}
