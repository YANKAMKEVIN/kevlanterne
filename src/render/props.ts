import * as THREE from 'three';
import { glowTexture } from './textures';

/** Petites pièces de décor et objets interactifs, construits une fois puis clonés. */
export const H = 1.2;

const glowCache = new Map<string, THREE.Texture>();
export function glow(color: string): THREE.Texture {
  let t = glowCache.get(color);
  if (!t) {
    t = glowTexture(color);
    glowCache.set(color, t);
  }
  return t;
}

export function glowSprite(color: string, size: number, opacity = 0.9): THREE.Sprite {
  const m = new THREE.SpriteMaterial({ map: glow(color), color: '#ffffff', transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}

const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, ...extra });

export function chestMesh(open: boolean, special: boolean): THREE.Group {
  const g = new THREE.Group();
  const wood = std('#5b3a22', { roughness: 0.8 });
  const iron = std(special ? '#c9a45c' : '#4a4540', { metalness: 0.7, roughness: 0.4 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.3), wood);
  base.position.y = 0.12;
  g.add(base);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.32), iron);
  band.position.y = 0.2;
  g.add(band);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.24, -0.15);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.46, 12, 1, false, 0, Math.PI), wood);
  lid.rotation.z = Math.PI / 2;
  lid.position.set(0, 0, 0.15);
  lidPivot.add(lid);
  const lidBand = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.05, 12, 1, false, 0, Math.PI), iron);
  lidBand.rotation.z = Math.PI / 2;
  lidBand.position.set(0, 0, 0.15);
  lidPivot.add(lidBand);
  lidPivot.rotation.x = open ? -1.9 : 0;
  g.add(lidPivot);
  if (!open) {
    const s = glowSprite(special ? '#ffcf6b' : '#ffb347', 0.5, 0.35);
    s.position.y = 0.34;
    g.add(s);
  }
  g.userData.lid = lidPivot;
  return g;
}

export function shrineMesh(color: string): THREE.Group {
  const g = new THREE.Group();
  const stone = std('#77706a', { roughness: 0.9 });
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.5, 8), stone);
  ped.position.y = 0.25;
  g.add(ped);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.16, 0.1, 10), std('#c9a45c', { metalness: 0.8, roughness: 0.35 }));
  bowl.position.y = 0.55;
  g.add(bowl);
  const flame = glowSprite('#ffcf6b', 0.7, 1);
  flame.position.y = 0.76;
  g.add(flame);
  const halo = glowSprite(color, 1.8, 0.35);
  halo.position.y = 0.7;
  g.add(halo);
  g.userData.flame = flame;
  return g;
}

export function fountainMesh(active: boolean): THREE.Group {
  const g = new THREE.Group();
  const stone = std('#6d6a66', { roughness: 0.85 });
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.22, 16, 1, true), stone);
  basin.position.y = 0.11;
  g.add(basin);
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(0.41, 20),
    new THREE.MeshStandardMaterial({ color: active ? '#6fe0ff' : '#2f3a40', emissive: active ? '#1d8fb0' : '#000000', emissiveIntensity: 0.9, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.18;
  g.add(water);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.55, 8), stone);
  pillar.position.y = 0.4;
  g.add(pillar);
  if (active) {
    const s = glowSprite('#7fe6ff', 1, 0.45);
    s.position.y = 0.4;
    g.add(s);
  }
  return g;
}

export function stairsMesh(down: boolean, wallMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  if (down) {
    // trémie dans le sol, marches qui s’enfoncent dans le noir
    for (let i = 0; i < 6; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.17), wallMat);
      step.position.set(0, -0.06 - 0.13 * i, 0.42 - i * 0.17);
      g.add(step);
    }
    const pit = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1), new THREE.MeshBasicMaterial({ color: '#000000' }));
    pit.position.y = -0.85;
    g.add(pit);
    const light = glowSprite('#ffb347', 1.1, 0.25);
    light.position.set(0, -0.5, -0.2);
    g.add(light);
  } else {
    // escalier qui monte dans le fond de la case, puits de lumière du dessus
    for (let i = 0; i < 6; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2 * (i + 1), 0.08), wallMat);
      step.position.set(0, 0.1 * (i + 1), -0.12 - i * 0.07);
      g.add(step);
    }
    const shaft = glowSprite('#cfe8ff', 1.4, 0.3);
    shaft.position.set(0, 1.0, -0.35);
    g.add(shaft);
  }
  return g;
}

export function gateMesh(): THREE.Group {
  const g = new THREE.Group();
  const iron = std('#3a3632', { metalness: 0.85, roughness: 0.45 });
  const bar = new THREE.CylinderGeometry(0.025, 0.025, H, 6);
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(bar, iron);
    m.position.set(-0.42 + i * 0.14, H / 2, 0);
    g.add(m);
  }
  for (const y of [0.25, 0.75]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.05), iron);
    cross.position.y = y;
    g.add(cross);
  }
  return g;
}

export function doorMesh(tex: THREE.Texture, locked: boolean): THREE.Group {
  const g = new THREE.Group();
  const frame = std('#2b2622', { roughness: 0.9 });
  for (const x of [-0.47, 0.47]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, H, 0.14), frame);
    post.position.set(x, H / 2, 0);
    g.add(post);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 0.14), frame);
  lintel.position.y = H - 0.06;
  g.add(lintel);
  const pivot = new THREE.Group();
  pivot.position.set(-0.43, 0, 0);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.86, H - 0.14, 0.06), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, color: locked ? '#b8b0a8' : '#ffffff' }));
  slab.position.set(0.43, (H - 0.14) / 2, 0);
  pivot.add(slab);
  if (locked) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.08), std('#c9a45c', { metalness: 0.8, roughness: 0.3, emissive: '#3a2a10' }));
    plate.position.set(0.7, 0.55, 0);
    pivot.add(plate);
  }
  g.add(pivot);
  g.userData.pivot = pivot;
  return g;
}

export function leverMesh(down: boolean): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.16), std('#3d3833', { metalness: 0.6 }));
  base.position.y = 0.15;
  g.add(base);
  const pivot = new THREE.Group();
  pivot.position.y = 0.28;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 6), std('#8a7b66', { metalness: 0.7 }));
  handle.position.y = 0.2;
  pivot.add(handle);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), std('#b33a2a', { emissive: '#3a0a05' }));
  knob.position.y = 0.4;
  pivot.add(knob);
  pivot.rotation.x = down ? 1.0 : -0.6;
  g.add(pivot);
  g.userData.pivot = pivot;
  return g;
}

export function padMesh(color: string): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 32), new THREE.MeshBasicMaterial({ color }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  g.add(ring);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 6, 24), new THREE.MeshBasicMaterial({ color }));
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.02;
  g.add(inner);
  const s = glowSprite(color, 0.9, 0.5);
  s.position.y = 0.2;
  g.add(s);
  g.userData.spin = ring;
  return g;
}

export function steleMesh(color: string): THREE.Group {
  const g = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.62, 0.1), std('#5f5953', { roughness: 0.95 }));
  slab.position.y = 0.31;
  g.add(slab);
  const runes = glowSprite(color, 0.45, 0.6);
  runes.position.set(0, 0.4, 0.07);
  g.add(runes);
  return g;
}

export function keyMesh(): THREE.Group {
  const g = new THREE.Group();
  const gold = std('#e0b860', { metalness: 0.9, roughness: 0.25, emissive: '#4a3510' });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 18), gold);
  ring.position.y = 0.12;
  g.add(ring);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.02), gold);
  shaft.position.y = -0.03;
  g.add(shaft);
  const bit = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), gold);
  bit.position.set(0.03, -0.1, 0);
  g.add(bit);
  const s = glowSprite('#ffcf6b', 0.6, 0.6);
  g.add(s);
  g.position.y = 0.5;
  g.userData.float = true;
  return g;
}

export function trapMesh(): THREE.Group {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.6), std('#3e3a36', { metalness: 0.6 }));
  plate.position.y = 0.015;
  g.add(plate);
  const spike = new THREE.ConeGeometry(0.03, 0.08, 5);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(spike, std('#8a8580', { metalness: 0.8 }));
    m.position.set(-0.2 + (i % 3) * 0.2, 0.06, -0.2 + Math.floor(i / 3) * 0.2);
    g.add(m);
  }
  return g;
}

export function runeMesh(color: string): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.36, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  return m;
}

/** Décor de zone : cristaux, bougies, braseros, champignons. */
export function decorMesh(zone: number, color: string, seed: number): THREE.Group {
  const g = new THREE.Group();
  const r = (k: number) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  if (zone === 1 || zone === 5) {
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 4; i++) {
      const h = 0.12 + r(i) * 0.25;
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.035 + r(i + 9) * 0.03, h, 5), mat);
      c.position.set((r(i + 3) - 0.5) * 0.2, h / 2, (r(i + 5) - 0.5) * 0.2);
      c.rotation.z = (r(i + 7) - 0.5) * 0.8;
      g.add(c);
    }
    const s = glowSprite(color, 0.55, 0.35);
    s.position.y = 0.12;
    g.add(s);
  } else if (zone === 2) {
    const wax = std('#e8e0c8', { roughness: 0.6 });
    for (let i = 0; i < 3; i++) {
      const h = 0.06 + r(i) * 0.12;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, h, 6), wax);
      c.position.set((r(i + 3) - 0.5) * 0.18, h / 2, (r(i + 5) - 0.5) * 0.18);
      g.add(c);
      const f = glowSprite('#9effd8', 0.16, 0.9);
      f.position.set(c.position.x, h + 0.03, c.position.z);
      g.add(f);
    }
  } else if (zone === 3) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.07, 0.1, 8), std('#2d2520', { metalness: 0.7 }));
    bowl.position.y = 0.3;
    g.add(bowl);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 6), std('#2d2520', { metalness: 0.7 }));
    leg.position.y = 0.15;
    g.add(leg);
    const f = glowSprite('#ff8a2f', 0.6, 0.85);
    f.position.y = 0.42;
    g.add(f);
    g.userData.flame = f;
  } else {
    const capMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.5 });
    const stem = std('#d8cbe0', { roughness: 0.7 });
    for (let i = 0; i < 3; i++) {
      const h = 0.06 + r(i) * 0.14;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, h, 5), stem);
      const x = (r(i + 3) - 0.5) * 0.2;
      const z = (r(i + 5) - 0.5) * 0.2;
      st.position.set(x, h / 2, z);
      g.add(st);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.035 + r(i + 1) * 0.03, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
      cap.position.set(x, h, z);
      g.add(cap);
    }
    const s = glowSprite(color, 0.45, 0.3);
    s.position.y = 0.1;
    g.add(s);
  }
  return g;
}
