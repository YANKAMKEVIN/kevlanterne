import { hashSeed, Rng } from '../core/rng';
import { monster, type MonsterDef } from '../data/monsters';

/**
 * Peintre de monstres : chaque créature est dessinée en couches (silhouette,
 * modelé, liseré de lumière, matière, yeux luminescents) sur un canvas
 * transparent. Les archétypes partagent la technique ; palettes et détails
 * propres à chaque monstre (couronnes, cristaux, rouages…) les distinguent.
 */
import { crystal, eyes, glowBlob, grain, model, rim, S, shade, type G, type Painter } from './paintKit';
import { eyeP, fungus, golem, plant, serpent, wraith } from './monsterArt2';

const cache = new Map<string, HTMLCanvasElement>();

export function monsterCanvas(id: string): HTMLCanvasElement {
  const hit = cache.get(id);
  if (hit) return hit;
  const m = monster(id);
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  if (!g) return c;
  paint(g, m);
  cache.set(id, c);
  return c;
}

function paint(g: G, m: MonsterDef): void {
  const rng = new Rng(hashSeed(m.id));
  const [body, accent, eye] = m.pal;
  // ombre portée
  const sh = g.createRadialGradient(S / 2, S * 0.93, 10, S / 2, S * 0.93, S * 0.38);
  sh.addColorStop(0, 'rgba(0,0,0,0.55)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.beginPath();
  g.ellipse(S / 2, S * 0.93, S * 0.38, S * 0.06, 0, 0, Math.PI * 2);
  g.fill();
  const P = PAINTERS[m.arch];
  P(g, rng, body, accent, eye, m);
  if (m.boss) crown(g, accent, eye, m);
}


const beast: Painter = (g, rng, body, accent, eye, m) => {
  const fire = m.id === 'salamandre';
  // queue
  g.beginPath();
  g.moveTo(150, 360);
  g.bezierCurveTo(60, 340, 40, 250, 90, 210);
  g.bezierCurveTo(80, 270, 110, 320, 170, 330);
  g.closePath();
  model(g, body, 110, 280, 90);
  // pattes
  for (const [x, w] of [
    [175, 34],
    [235, 30],
    [310, 32],
    [365, 36],
  ] as [number, number][]) {
    g.beginPath();
    g.moveTo(x - w / 2, 330);
    g.quadraticCurveTo(x - w / 2 - 6, 420, x - w / 2 + 4, 455);
    g.lineTo(x + w / 2 + 10, 458);
    g.quadraticCurveTo(x + w / 2, 400, x + w / 2, 330);
    g.closePath();
    model(g, shade(body, -0.2), x, 380, 60);
  }
  // corps voûté
  g.beginPath();
  g.moveTo(140, 330);
  g.bezierCurveTo(140, 230, 230, 175, 320, 190);
  g.bezierCurveTo(390, 200, 420, 260, 410, 330);
  g.bezierCurveTo(380, 375, 190, 380, 140, 330);
  g.closePath();
  model(g, body, 280, 270, 150);
  // tête
  g.beginPath();
  g.moveTo(360, 230);
  g.bezierCurveTo(400, 190, 470, 220, 478, 262);
  g.bezierCurveTo(482, 300, 440, 318, 400, 310);
  g.bezierCurveTo(370, 300, 350, 270, 360, 230);
  g.closePath();
  model(g, body, 415, 262, 70);
  // oreilles / crête
  for (const dx of [0, 26]) {
    g.beginPath();
    g.moveTo(380 + dx, 222);
    g.lineTo(372 + dx, fire ? 170 : 178);
    g.lineTo(402 + dx, 214);
    g.closePath();
    model(g, shade(body, -0.1), 388 + dx, 200, 30);
  }
  grain(g, rng, 1600, shade(accent, 0.2), 0.35, 1.8);
  if (fire) for (let i = 0; i < 9; i++) glowBlob(g, 180 + i * 26, 215 + Math.sin(i) * 14, 26, accent, 0.5);
  rim(g, accent, 120, 420, 420, 170);
  // dents
  g.fillStyle = '#f3ead8';
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(430 + i * 9, 298);
    g.lineTo(434 + i * 9, 312);
    g.lineTo(438 + i * 9, 298);
    g.fill();
  }
  eyes(g, eye, [
    [432, 246, 13],
    [458, 250, 10],
  ]);
};

const crawler: Painter = (g, rng, body, accent, eye, m) => {
  const brass = m.zone === 3;
  // pattes articulées
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const bx = 256 + side * (70 + i * 22);
      const by = 300 + i * 8;
      g.strokeStyle = shade(body, -0.35);
      g.lineWidth = 16 - i * 2;
      g.beginPath();
      g.moveTo(256 + side * 40, by);
      g.lineTo(bx + side * 40, by - 70 + i * 12);
      g.lineTo(bx + side * 62, by + 130 - i * 10);
      g.stroke();
      g.strokeStyle = shade(accent, -0.2);
      g.lineWidth = 3;
      g.stroke();
    }
  }
  // pinces
  for (const side of [-1, 1]) {
    g.beginPath();
    const x = 256 + side * 150;
    g.moveTo(256 + side * 60, 300);
    g.quadraticCurveTo(256 + side * 120, 230, x, 210);
    g.bezierCurveTo(x + side * 60, 190, x + side * 70, 260, x + side * 20, 260);
    g.lineTo(x + side * 50, 236);
    g.bezierCurveTo(x + side * 20, 226, x, 250, x - side * 10, 270);
    g.quadraticCurveTo(256 + side * 90, 300, 256 + side * 60, 320);
    g.closePath();
    model(g, body, x, 240, 80);
  }
  // carapace
  g.beginPath();
  g.ellipse(256, 300, 150, 92, 0, Math.PI, 0);
  g.bezierCurveTo(400, 360, 112, 360, 106, 300);
  g.closePath();
  model(g, body, 256, 290, 160);
  grain(g, rng, brass ? 300 : 1400, brass ? '#fff2c0' : shade(accent, 0.3), 0.3, brass ? 3 : 2);
  if (brass) {
    g.strokeStyle = 'rgba(255,230,160,0.5)';
    g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(256, 300, 140 - i * 30, 80 - i * 18, 0, Math.PI * 1.05, Math.PI * 1.95);
      g.stroke();
    }
  } else for (let i = 0; i < (m.elite ? 9 : 6); i++) crystal(g, 180 + rng.next() * 150, 250 - rng.next() * 30, 40 + rng.next() * 50, 12 + rng.next() * 8, accent, (rng.next() - 0.5) * 0.8);
  rim(g, accent, 120, 360, 380, 200);
  // pédoncules oculaires
  for (const side of [-1, 1]) {
    g.strokeStyle = shade(body, -0.2);
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(256 + side * 24, 300);
    g.lineTo(256 + side * 34, 262);
    g.stroke();
  }
  eyes(g, eye, [
    [222, 258, 13],
    [290, 258, 13],
  ]);
};

const blob: Painter = (g, rng, body, accent, eye, m) => {
  const big = m.size > 1.2;
  g.beginPath();
  g.moveTo(90, 450);
  g.bezierCurveTo(60, 320, 140, 140, 256, 130);
  g.bezierCurveTo(380, 140, 460, 320, 430, 450);
  for (let i = 0; i < 7; i++) {
    const x = 430 - i * 49;
    g.quadraticCurveTo(x - 20, 470 + (i % 2) * 18, x - 49, 450);
  }
  g.closePath();
  model(g, body, 256, 300, 210);
  // translucidité : cœur lumineux
  glowBlob(g, 256, 320, 120, accent, 0.35);
  for (let i = 0; i < 14; i++) glowBlob(g, 150 + rng.next() * 210, 220 + rng.next() * 200, 6 + rng.next() * 14, '#ffffff', 0.25);
  grain(g, rng, 900, shade(accent, 0.4), 0.25, 3);
  rim(g, accent, 120, 440, 400, 150, 0.6);
  // gouttes
  g.fillStyle = shade(body, 0.2);
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.ellipse(130 + i * 60, 470 + rng.next() * 10, 6, 10, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (big) for (let i = 0; i < 7; i++) crystal(g, 150 + i * 36, 175 + Math.abs(3 - i) * 14, 60 + rng.next() * 50, 16, accent, (i - 3) * 0.18);
  const n = big ? 5 : 3;
  const pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) pts.push([200 + (i * 112) / Math.max(1, n - 1), 250 + (i % 2) * 22, big ? 15 : 12]);
  eyes(g, eye, pts);
};

const winged: Painter = (g, rng, body, accent, eye, m) => {
  const moth = m.zone === 4;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(256, 240);
    if (moth) {
      g.bezierCurveTo(256 + side * 120, 90, 256 + side * 250, 110, 256 + side * 230, 250);
      g.bezierCurveTo(256 + side * 220, 330, 256 + side * 120, 360, 256, 290);
    } else {
      g.bezierCurveTo(256 + side * 90, 140, 256 + side * 200, 120, 256 + side * 245, 170);
      g.lineTo(256 + side * 210, 230);
      g.lineTo(256 + side * 225, 300);
      g.lineTo(256 + side * 170, 270);
      g.lineTo(256 + side * 150, 330);
      g.lineTo(256 + side * 100, 290);
      g.lineTo(256 + side * 60, 320);
    }
    g.closePath();
    model(g, shade(body, -0.1), 256 + side * 140, 220, 160);
    // nervures ou motifs
    g.save();
    g.clip();
    if (moth) {
      glowBlob(g, 256 + side * 160, 200, 50, eye, 0.7);
      glowBlob(g, 256 + side * 160, 200, 22, '#ffffff', 0.4);
    } else {
      g.strokeStyle = shade(accent, -0.3);
      g.lineWidth = 3;
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.moveTo(256, 250);
        g.lineTo(256 + side * (110 + k * 35), 150 + k * 40);
        g.stroke();
      }
    }
    g.restore();
  }
  grain(g, rng, 1200, shade(accent, 0.2), 0.3, 2);
  rim(g, accent, 60, 330, 460, 120, 0.4);
  // corps
  g.beginPath();
  g.ellipse(256, 270, 34, 78, 0, 0, Math.PI * 2);
  model(g, body, 256, 260, 80);
  g.beginPath();
  g.arc(256, 200, 32, 0, Math.PI * 2);
  model(g, body, 256, 200, 34);
  if (!moth) {
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(256 + side * 16, 180);
      g.lineTo(256 + side * 30, 140);
      g.lineTo(256 + side * 34, 184);
      g.closePath();
      model(g, body, 256 + side * 26, 165, 20);
    }
  } else {
    g.strokeStyle = shade(accent, 0.2);
    g.lineWidth = 2.5;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(256 + side * 10, 175);
      g.quadraticCurveTo(256 + side * 50, 110, 256 + side * 80, 120);
      g.stroke();
    }
  }
  eyes(g, eye, [
    [244, 200, 9],
    [268, 200, 9],
  ]);
};

type Look = 'hood' | 'skeleton' | 'knight' | 'miner' | 'drowned' | 'husk' | 'mask';
const LOOKS: Record<string, Look> = { mineur: 'miner', noye: 'drowned', ossuaire: 'skeleton', chevalierNoye: 'knight', pretreNoye: 'hood', fondeur: 'mask', jardinier: 'husk' };

const humanoid: Painter = (g, rng, body, accent, eye, m) => {
  const look = LOOKS[m.id] ?? 'hood';
  const caster = look === 'hood' || look === 'mask';
  const bone = '#d8cfb8';
  if (look === 'skeleton') {
    // jambes et bassin d’os
    g.strokeStyle = bone;
    g.lineCap = 'round';
    for (const side of [-1, 1]) {
      g.lineWidth = 16;
      g.beginPath();
      g.moveTo(256 + side * 30, 330);
      g.lineTo(256 + side * 44, 400);
      g.lineTo(256 + side * 40, 462);
      g.stroke();
    }
    g.beginPath();
    g.ellipse(256, 330, 62, 26, 0, 0, Math.PI * 2);
    model(g, bone, 256, 330, 70);
    // colonne et côtes
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(256, 320);
    g.lineTo(256, 170);
    g.stroke();
    for (let i = 0; i < 5; i++) {
      for (const side of [-1, 1]) {
        g.lineWidth = 8;
        g.beginPath();
        g.moveTo(256, 190 + i * 24);
        g.bezierCurveTo(256 + side * 70, 180 + i * 24, 256 + side * 80, 215 + i * 22, 256 + side * 30, 222 + i * 22);
        g.stroke();
      }
    }
    // cerclages de bronze
    g.strokeStyle = accent;
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(256, 240, 72, 16, 0, 0, Math.PI * 2);
    g.stroke();
  } else {
    // vêtement : robe, armure ou haillons
    g.beginPath();
    g.moveTo(256, 120);
    g.bezierCurveTo(340, 130, 360, 220, look === 'knight' ? 370 : 380, 300);
    g.bezierCurveTo(400, 380, 420, 440, 400, 470);
    g.lineTo(112, 470);
    g.bezierCurveTo(92, 440, 112, 380, 132, 300);
    g.bezierCurveTo(152, 220, 172, 130, 256, 120);
    g.closePath();
    model(g, body, 256, 300, 220);
    g.save();
    g.clip();
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      const x = 150 + i * 42;
      g.moveTo(x + rng.next() * 10, 240);
      g.quadraticCurveTo(x - 10, 360, x + (rng.next() - 0.5) * 30, 470);
      g.stroke();
    }
    if (look === 'knight') {
      // plastron et tassettes
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.ellipse(256, 200 + i * 44, 120 - i * 6, 30, 0, 0, Math.PI);
        model(g, shade(accent, -0.35 - i * 0.05), 256, 210 + i * 44, 120);
      }
    }
    if (look === 'mask') {
      g.fillStyle = shade(accent, -0.55);
      g.fillRect(186, 240, 140, 240);
      g.fillStyle = shade(accent, -0.3);
      for (let i = 0; i < 4; i++) g.fillRect(196, 260 + i * 50, 120, 4);
    }
    if (look === 'drowned' || look === 'husk') {
      // haillons déchirés
      g.fillStyle = 'rgba(0,0,0,0.5)';
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        const x = 120 + i * 32;
        g.moveTo(x, 470);
        g.lineTo(x + 16, 400 + rng.next() * 40);
        g.lineTo(x + 32, 470);
        g.fill();
      }
    }
    g.restore();
    grain(g, rng, 1400, shade(accent, 0.1), 0.25, 2);
  }
  // bras
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(256 + side * 70, 190);
    g.quadraticCurveTo(256 + side * 130, 260, 256 + side * 120, 340);
    g.lineTo(256 + side * 98, 340);
    g.quadraticCurveTo(256 + side * 100, 270, 256 + side * 50, 220);
    g.closePath();
    model(g, look === 'skeleton' ? bone : shade(body, look === 'drowned' ? 0.15 : -0.15), 256 + side * 100, 270, 80);
    g.fillStyle = look === 'skeleton' ? bone : shade(accent, -0.4);
    g.beginPath();
    g.ellipse(256 + side * 110, 350, 16, 20, 0, 0, Math.PI * 2);
    g.fill();
  }
  // objet tenu
  if (caster) {
    glowBlob(g, 256 + 112, 340, 70, accent, 0.8);
    glowBlob(g, 256 + 112, 340, 26, '#ffffff', 0.5);
  } else if (look === 'miner') {
    // pioche
    g.strokeStyle = '#6b4a2b';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(256 - 112, 380);
    g.lineTo(256 - 150, 150);
    g.stroke();
    g.strokeStyle = '#9aa3a8';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(256 - 210, 175);
    g.quadraticCurveTo(256 - 150, 130, 256 - 90, 170);
    g.stroke();
  } else if (look === 'husk') {
    // cisailles
    g.strokeStyle = shade(accent, -0.1);
    g.lineWidth = 8;
    for (const k of [-1, 1]) {
      g.beginPath();
      g.moveTo(256 - 112, 360);
      g.lineTo(256 - 150 + k * 22, 170);
      g.stroke();
    }
  } else if (look !== 'drowned') {
    g.strokeStyle = shade(accent, 0.1);
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(256 - 112, 380);
    g.lineTo(256 - 160, 120);
    g.stroke();
    g.fillStyle = shade(accent, 0.3);
    g.beginPath();
    g.moveTo(256 - 170, 110);
    g.lineTo(256 - 130, 150);
    g.lineTo(256 - 186, 160);
    g.closePath();
    g.fill();
  }
  // tête
  const eyesAt: [number, number, number][] = [
    [240, 158, 9],
    [272, 158, 9],
  ];
  if (look === 'hood' || look === 'husk') {
    g.beginPath();
    g.moveTo(256, 70);
    g.bezierCurveTo(320, 75, 330, 150, 316, 200);
    g.lineTo(196, 200);
    g.bezierCurveTo(182, 150, 192, 75, 256, 70);
    g.closePath();
    model(g, shade(body, -0.05), 256, 140, 80);
    g.beginPath();
    g.ellipse(256, 160, 40, 46, 0, 0, Math.PI * 2);
    g.fillStyle = '#07060a';
    g.fill();
    if (m.id === 'pretreNoye') {
      g.beginPath();
      g.moveTo(216, 82);
      g.lineTo(256, 10);
      g.lineTo(296, 82);
      g.closePath();
      model(g, shade(accent, -0.3), 256, 50, 60);
    }
  } else if (look === 'skeleton') {
    g.beginPath();
    g.ellipse(256, 130, 46, 52, 0, 0, Math.PI * 2);
    model(g, bone, 256, 125, 56);
    g.fillStyle = '#100c08';
    g.beginPath();
    g.ellipse(238, 132, 13, 15, 0, 0, Math.PI * 2);
    g.ellipse(274, 132, 13, 15, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(236, 168, 40, 10);
    eyesAt.splice(0, 2, [238, 134, 8], [274, 134, 8]);
  } else if (look === 'knight') {
    g.beginPath();
    g.moveTo(206, 190);
    g.lineTo(200, 110);
    g.quadraticCurveTo(256, 50, 312, 110);
    g.lineTo(306, 190);
    g.closePath();
    model(g, shade(accent, -0.25), 256, 130, 80);
    for (const k of [-1, 1]) {
      g.beginPath();
      g.moveTo(256 + k * 50, 100);
      g.quadraticCurveTo(256 + k * 110, 70, 256 + k * 100, 20);
      g.quadraticCurveTo(256 + k * 80, 70, 256 + k * 44, 84);
      g.closePath();
      model(g, bone, 256 + k * 80, 60, 40);
    }
    g.fillStyle = '#050405';
    g.fillRect(214, 140, 84, 12);
    eyesAt.splice(0, 2, [236, 146, 7], [276, 146, 7]);
  } else if (look === 'miner') {
    g.beginPath();
    g.ellipse(256, 150, 42, 48, 0, 0, Math.PI * 2);
    model(g, shade(body, 0.25), 256, 150, 50);
    g.beginPath();
    g.ellipse(256, 108, 58, 20, 0, Math.PI, 0);
    g.lineTo(314, 116);
    g.lineTo(198, 116);
    g.closePath();
    model(g, shade(accent, -0.3), 256, 100, 60);
    glowBlob(g, 256, 96, 34, eye, 0.9);
    g.fillStyle = '#0a0806';
    g.beginPath();
    g.ellipse(256, 160, 30, 30, 0, 0, Math.PI * 2);
    g.fill();
  } else if (look === 'drowned') {
    g.beginPath();
    g.ellipse(256, 142, 46, 54, 0, 0, Math.PI * 2);
    model(g, shade(body, 0.35), 256, 140, 58);
    g.strokeStyle = shade(body, -0.6);
    g.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      g.beginPath();
      const x = 214 + i * 8;
      g.moveTo(x, 100);
      g.bezierCurveTo(x - 10, 150, x + 12, 200, x - 4 + (rng.next() - 0.5) * 20, 250);
      g.stroke();
    }
    g.fillStyle = '#0b1210';
    g.beginPath();
    g.ellipse(256, 178, 14, 20, 0, 0, Math.PI * 2);
    g.fill();
  } else if (look === 'mask') {
    g.beginPath();
    g.ellipse(256, 140, 44, 54, 0, 0, Math.PI * 2);
    model(g, '#a37a45', 256, 130, 56);
    g.strokeStyle = '#3a2a18';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(226, 176);
    g.lineTo(286, 176);
    g.stroke();
    g.fillStyle = '#120b06';
    g.fillRect(222, 140, 22, 8);
    g.fillRect(268, 140, 22, 8);
    eyesAt.splice(0, 2, [233, 144, 7], [279, 144, 7]);
  }
  rim(g, accent, 120, 460, 400, 80, 0.45);
  if (look === 'husk') for (let i = 0; i < 6; i++) crystal(g, 210 + i * 18, 92, 30 + rng.next() * 25, 5, accent, (i - 2.5) * 0.25);
  eyes(g, eye, eyesAt);
};

const PAINTERS: Record<MonsterDef['arch'], Painter> = { beast, crawler, blob, winged, humanoid, wraith, golem, eye: eyeP, fungus, plant, serpent };

/** Couronne / halo des gardiens de Mèche. */
function crown(g: G, accent: string, eye: string, m: MonsterDef): void {
  g.save();
  g.globalCompositeOperation = 'destination-over';
  const grad = g.createRadialGradient(256, 200, 40, 256, 200, 250);
  grad.addColorStop(0, eye + 'aa');
  grad.addColorStop(0.4, accent + '33');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  g.restore();
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = eye;
  g.globalAlpha = 0.5;
  g.lineWidth = 3;
  g.shadowColor = eye;
  g.shadowBlur = 24;
  g.beginPath();
  g.ellipse(256, m.arch === 'blob' ? 120 : 70, 90, 22, 0, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}
