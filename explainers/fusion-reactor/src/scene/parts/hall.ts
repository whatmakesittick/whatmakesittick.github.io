import { CircleGeometry, CylinderGeometry, Group, ShaderMaterial, Vector2 } from 'three';
import { FLOOR_LEVEL, HALF_SWEEP, MAGNET, OPEN_DISTANCE } from '../constants';
import { PERSON } from '../../model/geometry';
import type { Point } from '../geometry/profile';
import { revolve } from '../geometry/revolve';
import { add, ink, merged, repeat, slab } from './kit';
import type { Kit } from './kit';
import { magnetPlaces } from './magnets';
import { litByPlasma } from './plasmaLight';

export interface Hall {
  readonly group: Group;
  setGap(gap: number): void;
  setDim(dim: number): void;
  setSides(near: boolean, far: boolean): void;
  setPerson(x: number, z: number): void;
}

export const HALL_LOOK = {
  background: '#1e1b17',
  floor: '#3d362e',
  inlay: '#6b5a3c',
  shade: 0.72,
} as const;

const FLOOR_RADIUS = 26;
const SLED = { inside: 1.75, outside: 3.65, top: FLOOR_LEVEL + 0.16 } as const;
const PEDESTAL = { radius: 0.62, foot: 0.86, top: -2.4 } as const;

const FLOOR_VERTEX = `varying vec2 vSpot; void main() { vSpot = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLOOR_FRAGMENT = /* glsl */ `
uniform vec3 uBackground, uFloor, uInlay; uniform vec2 uPerson, uSides; uniform float uShade, uOpen, uDim; uniform vec3 uSpill; uniform vec2 uParted; varying vec2 vSpot;
float line(float d, float w) { float soft = fwidth(d); return 1.0 - smoothstep(w, w + soft, abs(d)); }
float blob(vec2 p, float r) { return 1.0 - smoothstep(r * 0.72, r * 1.34, length(p)); }
float sled(vec2 p, float side) {
  float inside = smoothstep(-0.12, 0.5, side * p.x - uParted.x) , r = length(p - vec2(side * uParted.x, 0.0));
  return inside * smoothstep(1.35, 1.9, r) * (1.0 - smoothstep(3.6, 4.4, r));
}
float shadowOf(vec2 p) { return max(sled(p, 1.0) * uSides.x, sled(p, -1.0) * uSides.y); }
void main() {
  float r = length(vSpot);
  float turn = atan(vSpot.y, vSpot.x) / ${MAGNET.spacing.toFixed(5)};
  float spoke = abs(fract(turn) - 0.5) * ${MAGNET.spacing.toFixed(5)} * r;
  float wedge = 1.0 - smoothstep(0.0, 0.03, spoke - 0.42 * smoothstep(9.2, 5.4, r));
  wedge *= step(5.4, r) * step(r, 9.2);
  vec3 tone = mix(uFloor, uInlay, wedge * 0.32 + line(r - 5.2, 0.03) * 0.8 + line(r - 9.4, 0.018) * 0.6);
  float side = max(blob(vSpot - vec2(uOpen, 0.0), 3.9) * uSides.x * mix(1.0, smoothstep(-0.6, 0.6, vSpot.x - uParted.x), uParted.y),
    blob(vSpot + vec2(uOpen, 0.0), 3.9) * uSides.y * mix(1.0, smoothstep(-0.6, 0.6, -vSpot.x - uParted.x), uParted.y));
  tone *= 1.0 - uShade * max(side, blob(vSpot, 1.2) * 0.6);
  tone *= mix(1.0, 0.16, uDim);
  float pool = 0.024 / (0.35 + pow(abs(r - 1.95), 2.0) * 0.9) + 0.022 * exp(-r * r * 0.045);
  tone += uSpill * pool * uParted.y * (1.0 - 0.85 * max(shadowOf(vSpot), blob(vSpot, 0.95)));
  float person = blob((vSpot - uPerson) * vec2(1.0, 1.35), 0.26);
  tone *= 1.0 - 0.75 * person;
  gl_FragColor = vec4(mix(tone, uBackground * mix(1.0, 0.3, uDim), smoothstep(6.5, 20.0, r)), 1.0);
}`;

export function cradleParts(kit: Kit) {
  const outline: Point[] = [
    [SLED.outside, FLOOR_LEVEL],
    [SLED.outside, SLED.top],
    [SLED.inside, SLED.top],
    [SLED.inside, FLOOR_LEVEL],
  ];
  const sled = merged(
    outline.slice(1).map((point, index) =>
      revolve([point, outline[index] ?? point].reverse(), {
        from: 0,
        to: HALF_SWEEP,
        segments: 48,
      }),
    ),
  );
  const post = merged([
    slab([2.72, 2.96], [SLED.top, -1.72], [-0.07, 0.07]),
    slab([2.6, 3.08], [SLED.top, SLED.top + 0.06], [-0.16, 0.16]),
    slab([2.0, 2.14], [SLED.top, -2.0], [-0.06, 0.06]),
    slab([2.0, 2.9], [SLED.top + 0.36, SLED.top + 0.46], [-0.04, 0.04]),
  ]);
  const dark = litByPlasma(kit.finish('hall', 'darkSteel'), kit.light, { level: 0.6 });
  return (half: Group) => {
    add(half, sled, dark);
    repeat(half, post, dark, magnetPlaces());
  };
}

export function buildHall(kit: Kit): Hall {
  const group = new Group();
  const uniforms = {
    uBackground: { value: ink(HALL_LOOK.background) },
    uFloor: { value: ink(HALL_LOOK.floor) },
    uInlay: { value: ink(HALL_LOOK.inlay) },
    uSpill: kit.light.spill,
    uParted: kit.light.parted,
    uDim: { value: 0 },
    uSides: { value: new Vector2(1, 1) },
    uPerson: { value: new Vector2(PERSON.position[0], -PERSON.position[2]) },
    uShade: { value: HALL_LOOK.shade },
    uOpen: { value: 0 },
  };
  const floor = add(
    group,
    new CircleGeometry(FLOOR_RADIUS, 72),
    new ShaderMaterial({ vertexShader: FLOOR_VERTEX, fragmentShader: FLOOR_FRAGMENT, uniforms }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_LEVEL;
  floor.renderOrder = -1;
  const { radius, foot, top } = PEDESTAL;
  const pedestal = new CylinderGeometry(radius, foot, top - FLOOR_LEVEL, 48);
  add(group, pedestal.translate(0, (top + FLOOR_LEVEL) / 2, 0), kit.finish('hall', 'coreSteel'));
  return {
    group,
    setGap(gap) {
      uniforms.uOpen.value = gap * OPEN_DISTANCE;
    },
    setSides(near, far) {
      uniforms.uSides.value.set(near ? 1 : 0, far ? 1 : 0);
    },
    setPerson(x, z) {
      uniforms.uPerson.value.set(x, -z);
    },
    setDim(dim) {
      uniforms.uDim.value = dim;
    },
  };
}
