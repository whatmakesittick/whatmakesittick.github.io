import type { Look } from '../../geometry/bin';

const LEVEL = { hull: 0.27, room: 0.3, idle: 0.4, warm: 0.56, hot: 0.76 } as const;

function look(
  color: string,
  roughness: number,
  metalness: number,
  heat: number = LEVEL.room,
): Look {
  return { color, roughness, metalness, heat };
}

export const LAYER = {
  shield: look('#c9ccce', 0.42, 0.65, LEVEL.hull),
  shieldCut: look('#f4f5f6', 0.6, 0.1, LEVEL.hull),
  blanket: look('#d9b65c', 0.62, 0.15, LEVEL.hull),
  blanketCut: look('#f0cf74', 0.85, 0, LEVEL.hull),
  fabric: look('#ece7d6', 0.95, 0, LEVEL.hull),
  fabricCut: look('#fbf7ea', 0.95, 0, LEVEL.hull),
  hull: look('#9fb0a4', 0.5, 0.45, LEVEL.hull),
  hullRib: look('#b4c4b8', 0.5, 0.45, LEVEL.hull),
  hullCut: look('#f7f8f8', 0.45, 0.2, LEVEL.hull),
  lining: look('#8d938f', 0.8, 0.1, LEVEL.hull),
} as const satisfies Record<string, Look>;

export const ROOM_TONE = {
  panel: look('#ebe9e2', 0.62, 0),
  cream: look('#d8d3c4', 0.7, 0, LEVEL.idle + 0.06),
  shadow: look('#6d6f6d', 0.7, 0.1),
  gap: look('#1b1c1e', 0.8, 0),
  post: look('#a3a6a6', 0.42, 0.55),
  holes: look('#3a3c3e', 0.6, 0.3),
  rail: look('#1d5cae', 0.34, 0.35),
  railFoot: look('#c9ccce', 0.35, 0.7),
  grille: look('#b7a681', 0.55, 0.4),
  mesh: look('#4c463a', 0.6, 0.4),
  silver: look('#b9bdc1', 0.38, 0.65, LEVEL.idle + 0.1),
  black: look('#1c1d20', 0.55, 0.15, LEVEL.warm),
  machine: look('#c9c7c0', 0.55, 0.15, LEVEL.warm),
  velcro: look('#d79f35', 0.9, 0),
  label: look('#2458a6', 0.7, 0),
  white: look('#f6f5f0', 0.7, 0),
  red: look('#b8432c', 0.7, 0),
  bag: look('#e6e2d6', 0.95, 0),
  bagBlue: look('#27406f', 0.95, 0),
  hatch: look('#98958d', 0.45, 0.45),
  cable: look('#eceae4', 0.75, 0),
  cableBlue: look('#7fa6d6', 0.6, 0),
  cableBlack: look('#26272a', 0.6, 0),
} as const satisfies Record<string, Look>;

export const GLOW = {
  lamp: look('#fff6e6', 0.5, 0, LEVEL.room),
  screen: look('#6f9fd0', 0.3, 0, LEVEL.hot),
  text: look('#e8f3ff', 0.3, 0, LEVEL.hot),
  green: look('#7df06a', 0.4, 0, LEVEL.warm),
  amber: look('#ffb648', 0.4, 0, LEVEL.warm),
  grow: look('#8d8297', 0.4, 0, LEVEL.warm),
  cool: look('#8fb3cc', 0.4, 0, LEVEL.warm),
} as const satisfies Record<string, Look>;

export const GEAR = {
  frame: look('#aeb2b4', 0.42, 0.6, LEVEL.idle),
  shell: look('#e4e2da', 0.6, 0.02, LEVEL.idle),
  box: look('#25272b', 0.5, 0.2, LEVEL.hot),
  boxFin: look('#34373c', 0.42, 0.4, LEVEL.hot),
  plate: look('#c4cbd0', 0.32, 0.7, LEVEL.warm),
  tube: look('#d5d9dc', 0.28, 0.85, LEVEL.idle),
  fitting: look('#e2e4e5', 0.25, 0.9, LEVEL.idle),
  collar: look('#2f5f9e', 0.4, 0.4, LEVEL.idle),
  braid: look('#aab0b4', 0.45, 0.75, LEVEL.idle),
  pump: look('#c9b98f', 0.4, 0.55, LEVEL.warm),
  motor: look('#33363b', 0.45, 0.35, LEVEL.hot),
  tank: look('#d9dcde', 0.3, 0.75, LEVEL.idle),
  fan: look('#3b3f45', 0.5, 0.2, LEVEL.warm),
  wire: look('#e7e4da', 0.8, 0, LEVEL.idle),
  wireDark: look('#4a4d52', 0.7, 0, LEVEL.idle),
  lagging: look('#eeeae0', 0.92, 0, LEVEL.hull),
  bracket: look('#a9adaf', 0.45, 0.6, LEVEL.hull),
  housing: look('#e6e4dc', 0.7, 0.05, LEVEL.idle),
} as const satisfies Record<string, Look>;
