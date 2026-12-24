import type { Look } from '../geometry/bin';
import { HEAT } from '../finishes';

function look(color: string, roughness: number, metalness: number): Look {
  return { color, roughness, metalness, heat: HEAT.module };
}

export const SHELL = {
  kibo: look('#e3e8ee', 0.34, 0.82),
  columbus: look('#cfdcea', 0.27, 0.86),
  harmony: look('#c2c3bf', 0.46, 0.6),
  destiny: look('#bcc2c9', 0.42, 0.68),
  unity: look('#bfbfba', 0.5, 0.58),
  quest: look('#c9cac8', 0.44, 0.62),
  tranquility: look('#c6c9c8', 0.44, 0.62),
  leonardo: look('#d3d8dc', 0.2, 0.93),
  bishop: look('#cfd1d2', 0.4, 0.7),
  cygnus: look('#d6dade', 0.32, 0.82),
} as const satisfies Record<string, Look>;

export const TONES = {
  recess: look('#0c0d0f', 0.8, 0.1),
  adapter: look('#1b1c1f', 0.7, 0.1),
  ringGrey: look('#8d9092', 0.45, 0.75),
  seam: look('#34373b', 0.6, 0.5),
  fitting: look('#eceae4', 0.6, 0.1),
  hatchTan: look('#b3a289', 0.6, 0.3),
  hatchDark: look('#5b554c', 0.6, 0.4),
  glass: look('#0a0f1c', 0.08, 0.2),
  glassBlue: look('#10264a', 0.1, 0.4),
  litGlass: look('#241f18', 0.14, 61),
  lamp: look('#fff0d2', 0.4, 4),
  shutter: look('#2b2c30', 0.6, 0.3),
  beam: look('#d2c8b8', 0.9, 0),
  grab: look('#8f8a78', 0.5, 0.4),
  darkCloth: look('#4f4c46', 0.9, 0),
  strap: look('#a89c88', 0.85, 0),
  endCone: look('#4b4f53', 0.35, 0.8),
  hullWhite: look('#e9e8e2', 0.5, 0.05),
  hullGrey: look('#a9aba6', 0.6, 0.15),
  greenCloth: look('#c4c6b8', 0.95, 0),
  beigeCloth: look('#ffffff', 0.92, 0),
  goldCloth: look('#f6e6c4', 0.9, 0),
  paleCloth: look('#ffffff', 0.85, 0),
  shipCloth: look('#6b6d6d', 0.95, 0),
  shipDark: look('#3f4042', 0.95, 0),
  shipGrey: look('#8c908c', 0.7, 0.1),
  shipWhite: look('#eceeef', 0.38, 0.02),
  heatShield: look('#3a3634', 0.8, 0.1),
  spar: look('#dcdcd6', 0.5, 0.2),
  rust: look('#8e5237', 0.7, 0.2),
  trunkCells: look('#15171f', 0.35, 0.25),
  fanDark: look('#2a2038', 0.42, 0.25),
  fanOrange: look('#e0743a', 0.55, 0.05),
  discBlue: look('#9db6cf', 0.35, 0.6),
  arrayBlue: look('#ffffff', 0.32, 0.25),
  arrayBack: look('#ffffff', 0.55, 0.15),
  folded: look('#a08a6c', 0.6, 0.2),
  armWhite: look('#efece4', 0.62, 0),
  armBand: look('#26272a', 0.6, 0.2),
} as const satisfies Record<string, Look>;
