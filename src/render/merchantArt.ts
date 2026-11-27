/** Portrait du colporteur des profondeurs (sprite transparent). */
let cached: HTMLCanvasElement | null = null;

export function merchantCanvas(): HTMLCanvasElement {
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  if (!g) return c;
  // sac à dos chargé
  g.fillStyle = '#4a3524';
  g.beginPath();
  g.ellipse(150, 120, 62, 74, 0.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#6b4c30';
  for (let i = 0; i < 5; i++) {
    g.fillRect(110 + i * 14, 60 + (i % 2) * 8, 10, 30);
  }
  // cape
  const grad = g.createLinearGradient(80, 60, 170, 250);
  grad.addColorStop(0, '#6a5a48');
  grad.addColorStop(1, '#2a221a');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(118, 56);
  g.bezierCurveTo(170, 60, 180, 160, 190, 246);
  g.lineTo(60, 246);
  g.bezierCurveTo(66, 160, 70, 60, 118, 56);
  g.fill();
  // capuche et visage dans l’ombre
  g.fillStyle = '#3e3328';
  g.beginPath();
  g.ellipse(118, 72, 34, 38, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#0c0907';
  g.beginPath();
  g.ellipse(120, 80, 20, 24, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffd59a';
  g.fillRect(110, 78, 5, 3);
  g.fillRect(124, 78, 5, 3);
  // bâton et lanterne
  g.strokeStyle = '#5a4026';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(178, 246);
  g.lineTo(196, 90);
  g.stroke();
  const lg = g.createRadialGradient(200, 100, 2, 200, 100, 34);
  lg.addColorStop(0, '#fff3c4');
  lg.addColorStop(0.3, '#ffb347');
  lg.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = lg;
  g.beginPath();
  g.arc(200, 100, 34, 0, Math.PI * 2);
  g.fill();
  cached = c;
  return c;
}
