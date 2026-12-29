/**
 * Chorégraphie du ticket de l'accueil : fonctions pures, sans DOM.
 * `p` = progression 0 → 1 dans la section épinglée.
 */
export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
/** Position de v entre a et b, bornée à 0–1. */
export const range = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** Début de chaque étape : scanner, jouer, gagner, revenir. */
export const STEP_STARTS = [0, 0.22, 0.5, 0.74] as const;
/** Part de défilement pendant laquelle un segment sort de l'imprimante. */
export const PRINT = 0.1;

export const BEATS = {
  scan: [0.02, 0.18], // la ligne de lecture traverse le QR
  spin: [0.24, 0.46], // la roue tourne, ralentit, s'arrête
  stamp: [0.58, 0.65], // le tampon « GAGNÉ » frappe le ticket
  loyalty: [0.84, 0.92], // la 7e case se remplit
} as const;

/** L'angle final est un multiple de 360 : le secteur gagnant est sous le pointeur. */
const WHEEL_FROM = 150;
const WHEEL_TO = 1080;

export function activeStep(p: number) {
  let step = 0;
  STEP_STARTS.forEach((start, i) => {
    if (p >= start) step = i;
  });
  return step;
}

/**
 * Longueur de papier sortie, en pixels. `ends` = bas de chaque segment depuis
 * le haut du ticket. Le premier segment sort pendant l'approche de la section
 * (`approach` 0 → 1) : le QR est déjà là quand la scène s'épingle.
 */
export function printedLength(p: number, approach: number, ends: number[]) {
  let length = (ends[0] ?? 0) * easeOutCubic(clamp(approach));
  for (let i = 1; i < ends.length; i++) {
    const start = STEP_STARTS[i];
    length += (ends[i] - ends[i - 1]) * easeOutCubic(range(p, start, start + PRINT));
  }
  return length;
}

export const wheelAngle = (p: number) =>
  WHEEL_FROM + (WHEEL_TO - WHEEL_FROM) * easeOutCubic(range(p, ...BEATS.spin));
