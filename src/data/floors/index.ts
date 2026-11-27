import { F1, F2, F3 } from './zone1';
import { F4, F5, F6 } from './zone2';
import { F7, F8, F9 } from './zone3';
import { F10, F11, F12 } from './zone4';
import type { FloorDef } from './types';

export const FLOORS: FloorDef[] = [F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12];
export const LAST_FLOOR = FLOORS.length;
/** Les étages de l’Abîme commencent à cet identifiant (101 = profondeur 1). */
export const ABYSS_BASE = 100;
export * from './types';
