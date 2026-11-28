/** Source lumineuse d’un accessoire (autel, fontaine, braises…). */
export interface Emitter {
  x: number;
  y: number;
  z: number;
  color: string;
  power: number;
}

/**
 * Remplit `out` avec les `k` émetteurs les plus proches de (px, pz) à moins de
 * √maxD2 cases, du plus proche au plus lointain. Aucune allocation : appelé à
 * chaque image, `out` et `dist` sont réutilisés.
 */
export function nearestEmitters(list: readonly Emitter[], px: number, py: number, pz: number, k: number, maxD2: number, out: Emitter[], dist: number[]): number {
  if (k <= 0) return 0;
  let n = 0;
  for (const e of list) {
    const dx = e.x - px;
    const dy = e.y - py;
    const dz = e.z - pz;
    const d = dx * dx + dy * dy + dz * dz;
    if (d >= maxD2) continue;
    if (n === k && d >= (dist[n - 1] as number)) continue;
    // insertion triée
    let i = n < k ? n++ : n - 1;
    while (i > 0 && (dist[i - 1] as number) > d) {
      dist[i] = dist[i - 1] as number;
      out[i] = out[i - 1] as Emitter;
      i--;
    }
    dist[i] = d;
    out[i] = e;
  }
  return n;
}
