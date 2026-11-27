import type { Painter } from './paintKit';
import { crystal, eyes, glowBlob, grain, model, rim, S, shade } from './paintKit';

/* Archétypes : spectres, golems, yeux, champignons, plantes, serpents. */

export const wraith: Painter = (g, rng, body, accent, eye, m) => {
  const boss = !!m.boss;
  glowBlob(g, 256, 250, 220, accent, boss ? 0.28 : 0.18);
  // voile en lambeaux
  g.beginPath();
  g.moveTo(256, 80);
  g.bezierCurveTo(360, 90, 390, 200, 400, 300);
  const tails = boss ? 9 : 7;
  for (let i = 0; i <= tails; i++) {
    const x = 400 - (i * 290) / tails;
    const y = 470 - (i % 2) * 70 - rng.next() * 30;
    g.quadraticCurveTo(x + 10, y - 40, x, y);
  }
  g.bezierCurveTo(120, 200, 150, 90, 256, 80);
  g.closePath();
  model(g, body, 256, 260, 220);
  g.save();
  g.clip();
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.03 + rng.next() * 0.05})`;
    g.lineWidth = 2 + rng.next() * 6;
    g.beginPath();
    const x = 120 + rng.next() * 270;
    g.moveTo(x, 120 + rng.next() * 80);
    g.bezierCurveTo(x + 30, 260, x - 30, 360, x + (rng.next() - 0.5) * 60, 480);
    g.stroke();
  }
  g.restore();
  rim(g, accent, 100, 470, 420, 90, 0.5);
  // mains spectrales
  for (const side of [-1, 1]) {
    g.strokeStyle = shade(accent, 0.2);
    g.globalAlpha = 0.85;
    g.lineWidth = 4;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.moveTo(256 + side * 110, 300);
      g.quadraticCurveTo(256 + side * (150 + k * 6), 320 + k * 6, 256 + side * (160 + k * 10), 360 + k * 12);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  g.beginPath();
  g.ellipse(256, 170, 54, 64, 0, 0, Math.PI * 2);
  g.fillStyle = '#030305';
  g.fill();
  if (boss) {
    glowBlob(g, 256, 300, 60, eye, 0.6);
    eyes(g, eye, [
      [234, 168, 12],
      [278, 168, 12],
      [256, 140, 8],
    ]);
  } else
    eyes(g, eye, [
      [238, 170, 10],
      [274, 170, 10],
    ]);
};

export const golem: Painter = (g, rng, body, accent, eye, m) => {
  const salt = m.zone === 1;
  const block = (x: number, y: number, w: number, h: number, k = 0) => {
    g.beginPath();
    g.moveTo(x + 8, y);
    g.lineTo(x + w - 4, y + 6);
    g.lineTo(x + w, y + h - 8);
    g.lineTo(x + w - 10, y + h);
    g.lineTo(x + 4, y + h - 4);
    g.lineTo(x, y + 10);
    g.closePath();
    model(g, shade(body, k), x + w / 2, y + h / 2, Math.max(w, h));
  };
  // jambes
  block(170, 350, 70, 110, -0.2);
  block(275, 350, 70, 110, -0.25);
  // torse massif
  block(130, 160, 252, 210, 0);
  // bras / poings
  block(60, 180, 80, 170, -0.1);
  block(372, 180, 80, 170, -0.1);
  block(50, 330, 100, 90, 0.05);
  block(362, 330, 100, 90, 0.05);
  // tête
  block(206, 92, 100, 84, 0.1);
  grain(g, rng, 1300, salt ? '#ffffff' : shade(accent, 0.3), 0.25, 2.5);
  // fissures incandescentes / veines
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.strokeStyle = accent;
  g.shadowColor = accent;
  g.shadowBlur = 18;
  g.lineWidth = 3.5;
  for (let i = 0; i < 9; i++) {
    let x = 150 + rng.next() * 210;
    let y = 180 + rng.next() * 160;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (rng.next() - 0.5) * 50;
      y += (rng.next() - 0.3) * 40;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
  if (salt) for (let i = 0; i < 6; i++) crystal(g, 150 + i * 40, 170, 40 + rng.next() * 40, 13, accent, (i - 2.5) * 0.3);
  else {
    // cœur de forge
    glowBlob(g, 256, 255, m.boss ? 90 : 55, accent, 0.9);
    glowBlob(g, 256, 255, m.boss ? 40 : 22, '#ffffff', 0.7);
  }
  rim(g, accent, 80, 460, 430, 100, 0.4);
  eyes(g, eye, [
    [238, 132, 9],
    [276, 132, 9],
  ]);
};

export const eyeP: Painter = (g, rng, body, accent, eye) => {
  glowBlob(g, 256, 250, 200, accent, 0.2);
  // anneaux / tentacules
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    g.strokeStyle = shade(body, -0.2);
    g.lineWidth = 12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 110, 250 + Math.sin(a) * 110);
    g.quadraticCurveTo(256 + Math.cos(a + 0.4) * 180, 250 + Math.sin(a + 0.4) * 180, 256 + Math.cos(a + 0.1) * 215, 250 + Math.sin(a + 0.1) * 215);
    g.stroke();
    g.strokeStyle = shade(accent, -0.1);
    g.lineWidth = 3;
    g.stroke();
  }
  g.beginPath();
  g.arc(256, 250, 130, 0, Math.PI * 2);
  model(g, body, 256, 250, 140);
  grain(g, rng, 900, shade(accent, 0.2), 0.25, 2);
  // sclérotique, iris, pupille
  g.beginPath();
  g.ellipse(256, 250, 96, 70, 0, 0, Math.PI * 2);
  const sc = g.createRadialGradient(240, 230, 10, 256, 250, 100);
  sc.addColorStop(0, '#fbf6ea');
  sc.addColorStop(1, '#9b8f7f');
  g.fillStyle = sc;
  g.fill();
  g.strokeStyle = 'rgba(160,30,30,0.35)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    const a = rng.next() * Math.PI * 2;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 92, 250 + Math.sin(a) * 66);
    g.quadraticCurveTo(256 + Math.cos(a + 0.2) * 70, 250 + Math.sin(a + 0.2) * 50, 256 + Math.cos(a) * 52, 250 + Math.sin(a) * 40);
    g.stroke();
  }
  eyes(g, eye, [[256, 250, 52]]);
  g.beginPath();
  g.ellipse(256, 250, 12, 34, 0, 0, Math.PI * 2);
  g.fillStyle = '#050307';
  g.fill();
  rim(g, accent, 100, 400, 420, 100, 0.35);
};

export const fungus: Painter = (g, rng, body, accent, eye, m) => {
  const big = m.size > 1.2;
  const cap = big ? 200 : 160;
  // pied
  g.beginPath();
  g.moveTo(200, 470);
  g.bezierCurveTo(210, 380, 215, 300, 225, 240);
  g.lineTo(290, 240);
  g.bezierCurveTo(300, 300, 305, 380, 315, 470);
  g.closePath();
  model(g, shade(body, 0.3), 256, 360, 120);
  // chapeau
  g.beginPath();
  g.moveTo(256 - cap, 250);
  g.bezierCurveTo(256 - cap, 90, 256 + cap, 90, 256 + cap, 250);
  g.bezierCurveTo(256 + cap * 0.6, 280, 256 - cap * 0.6, 280, 256 - cap, 250);
  g.closePath();
  model(g, body, 256, 190, cap);
  grain(g, rng, 900, shade(accent, 0.2), 0.3, 2);
  // taches luminescentes
  for (let i = 0; i < (big ? 14 : 9); i++) {
    const x = 256 + (rng.next() - 0.5) * cap * 1.5;
    const y = 140 + rng.next() * 90;
    glowBlob(g, x, y, 14 + rng.next() * 16, accent, 0.85);
  }
  rim(g, accent, 80, 300, 420, 100, 0.4);
  // lamelles
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 16; i++) {
    g.beginPath();
    g.moveTo(256 + (i - 8) * cap * 0.11, 262);
    g.lineTo(256 + (i - 8) * cap * 0.05, 245);
    g.stroke();
  }
  // spores flottantes
  for (let i = 0; i < 30; i++) glowBlob(g, rng.next() * S, rng.next() * 300, 3 + rng.next() * 5, eye, 0.6);
  eyes(g, eye, [
    [236, 330, 9],
    [276, 330, 9],
  ]);
};

export const plant: Painter = (g, rng, body, accent, eye) => {
  // tiges et ronces
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = shade(body, -0.2 + rng.next() * 0.3);
    g.lineWidth = 14 + rng.next() * 10;
    g.lineCap = 'round';
    g.beginPath();
    const x = 120 + i * 34;
    g.moveTo(x, 470);
    g.bezierCurveTo(x + (rng.next() - 0.5) * 160, 360, x + (rng.next() - 0.5) * 200, 260, 256 + (rng.next() - 0.5) * 140, 200 + rng.next() * 40);
    g.stroke();
    g.strokeStyle = shade(accent, -0.3);
    g.lineWidth = 3;
    g.stroke();
  }
  // épines
  g.fillStyle = shade(accent, 0.3);
  for (let i = 0; i < 40; i++) {
    const x = 120 + rng.next() * 270;
    const y = 220 + rng.next() * 240;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 6, y - 16);
    g.lineTo(x + 10, y);
    g.fill();
  }
  // gueule
  g.beginPath();
  g.ellipse(256, 200, 100, 80, 0, 0, Math.PI * 2);
  model(g, body, 256, 190, 110);
  g.beginPath();
  g.ellipse(256, 215, 70, 40, 0, 0, Math.PI * 2);
  g.fillStyle = '#12040a';
  g.fill();
  glowBlob(g, 256, 222, 50, eye, 0.5);
  g.fillStyle = '#f2e9d8';
  for (let i = 0; i < 9; i++) {
    const x = 196 + i * 15;
    g.beginPath();
    g.moveTo(x, 182);
    g.lineTo(x + 6, 208);
    g.lineTo(x + 12, 182);
    g.fill();
    g.beginPath();
    g.moveTo(x, 250);
    g.lineTo(x + 6, 226);
    g.lineTo(x + 12, 250);
    g.fill();
  }
  rim(g, accent, 100, 470, 420, 120, 0.45);
};

export const serpent: Painter = (g, rng, body, accent, eye) => {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const path = () => {
    g.beginPath();
    g.moveTo(120, 470);
    g.bezierCurveTo(60, 380, 420, 400, 380, 300);
    g.bezierCurveTo(350, 220, 150, 260, 190, 170);
  };
  path();
  g.strokeStyle = shade(body, -0.5);
  g.lineWidth = 78;
  g.stroke();
  path();
  g.strokeStyle = body;
  g.lineWidth = 62;
  g.stroke();
  path();
  g.strokeStyle = shade(body, 0.25);
  g.lineWidth = 22;
  g.stroke();
  // nageoire dorsale
  path();
  g.setLineDash([6, 14]);
  g.strokeStyle = shade(accent, -0.1);
  g.lineWidth = 86;
  g.globalAlpha = 0.35;
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
  // tête
  g.beginPath();
  g.moveTo(150, 170);
  g.bezierCurveTo(160, 100, 260, 90, 290, 130);
  g.bezierCurveTo(300, 160, 260, 190, 220, 196);
  g.closePath();
  model(g, body, 220, 140, 80);
  g.fillStyle = '#f0e6d2';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(230 + i * 9, 182 - i * 4);
    g.lineTo(233 + i * 9, 196 - i * 4);
    g.lineTo(237 + i * 9, 180 - i * 4);
    g.fill();
  }
  grain(g, rng, 1500, shade(accent, 0.3), 0.3, 2);
  rim(g, accent, 80, 470, 400, 100, 0.45);
  eyes(g, eye, [[238, 128, 11]]);
};

