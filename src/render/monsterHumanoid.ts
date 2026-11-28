import { crystal, eyes, glowBlob, grain, model, rim, shade, type Painter } from './paintKit';

/* Archétype humanoïde : mineurs, noyés, ossuaires, chevaliers, prêtres, fondeurs, jardiniers. */

type Look = 'hood' | 'skeleton' | 'knight' | 'miner' | 'drowned' | 'husk' | 'mask';
const LOOKS: Record<string, Look> = { mineur: 'miner', noye: 'drowned', ossuaire: 'skeleton', chevalierNoye: 'knight', pretreNoye: 'hood', fondeur: 'mask', jardinier: 'husk' };

export const humanoid: Painter = (g, rng, body, accent, eye, m) => {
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
