import {
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  FloatType,
  FrontSide,
  Group,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  Points,
  RGBAFormat,
  ShaderMaterial,
  SphereGeometry,
} from 'three';
import type { Object3D } from 'three';
import { FULL_TURN } from '@core/math';
import { KINK_CONTACT_PHI, PLASMA } from '../constants';
import type { ChargeId, PairPath } from '../../ids';
import { axisDistance, cylinderPoint, toroidalAngle } from '../../model/geometry';
import { GYRO_RADIUS_M, GYRO_TURNS_PER_LAP, chargePoint, guidingCentre } from '../../model/pair';
import { HELD_LAPS, STEPS_PER_LAP } from '../../model/pairPath';
import { offset, sampled } from '../geometry/profile';
import type { Point } from '../geometry/profile';
import { revolve } from '../geometry/revolve';
import { ink } from './kit';
import { tileWall } from './vessel';

export interface ParticleState {
  readonly twist: number;
  readonly path: PairPath;
  readonly lap: number;
  readonly contactGlow: number;
}

export interface ParticleGroups {
  readonly glass: Object3D;
  readonly lines: Object3D;
  readonly specks: Object3D;
  readonly buckled: readonly Object3D[];
  readonly pair: readonly Object3D[];
}

export interface ParticleView {
  readonly group: Group;
  readonly drawn: ParticleGroups;
  set(state: ParticleState): void;
  setTime(seconds: number): void;
  dispose(): void;
}

interface Species {
  readonly id: ChargeId;
  readonly travel: 1 | -1;
  readonly color: string;
  readonly width: number;
  readonly head: number;
}

const TRAIL_LAPS = 0.72;
const TRAIL_STEPS = 1400;
const TRAIL_SIDES = 5;
const PATH_POINTS = HELD_LAPS * STEPS_PER_LAP + 1;
const LINES = 7;
const BRIGHT_LINE = 3.4;
const LINE_STEPS = 200;
const SPECKS = 130;
const BURN_SIZE = 0.42;
const GLASS_BELLY = { rim: 2.25, reach: 0.2, height: 0.86 } as const;
const KINK_BURN_SCALE = 1.5;
const CALM_LEVEL = 0.16;
const ROPE = { radius: 0.17, stretch: 1.45, reach: 0.52, steps: 144, sides: 18 } as const;

const INK = {
  glass: '#d8c9ab',
  lines: '#cbb892',
  line: 0.17,
  speck: 0.3,
  glassLevel: 0.8,
} as const;

const SPECIES: readonly Species[] = [
  { id: 'electron', travel: -1, color: '#58c8ff', width: 0.014, head: 0.052 },
  { id: 'ion', travel: 1, color: '#ffb14a', width: 0.018, head: 0.074 },
];

const LOOK_VERTEX = `varying vec3 vSide, vLook;
void main() { vec4 view = modelViewMatrix * vec4(position, 1.0); vSide = normalMatrix * normal; vLook = -view.xyz; gl_Position = projectionMatrix * view; }`;
const GLASS = `uniform vec3 uColor; uniform float uAlpha; varying vec3 vSide, vLook;
void main() { float rim = pow(1.0 - abs(dot(normalize(vSide), normalize(vLook))), 3.0); gl_FragColor = vec4(uColor, (0.02 + 0.4 * rim) * uAlpha); }`;
const FIELD_VERTEX = `uniform float uTwist, uTime; attribute vec3 aSeed; varying float vShow;
void main() {
  float charge = aSeed.z, size = aSeed.y, life = 0.0, phi = position.x;
  float loose = 1.0 - smoothstep(0.0, 0.1, uTwist);
  if (charge != 0.0) { life = fract(uTime * 0.09 + aSeed.x * 3.7 + phi); phi += charge * uTime * (0.45 + 0.2 * fract(aSeed.x * 9.1)); }
  float theta = aSeed.x + uTwist * phi;
  float r = ${PLASMA.major.toFixed(2)} + size * cos(theta) + loose * life * life * 0.3 * abs(charge);
  float y = size * 1.7 * sin(theta) + loose * charge * life * 0.45;
  vShow = charge == 0.0 ? (aSeed.x == 0.0 ? ${BRIGHT_LINE.toFixed(1)} : 1.0) : sin(life * 3.1416);
  vec4 view = modelViewMatrix * vec4(-sin(phi) * r, y, -cos(phi) * r, 1.0);
  gl_Position = projectionMatrix * view; gl_PointSize = clamp(17.0 / -view.z, 1.5, 4.0);
}`;
const FIELD = `uniform vec3 uColor; uniform float uAlpha; varying float vShow; void main() { gl_FragColor = vec4(uColor, uAlpha * vShow); }`;
const TRAIL_VERTEX = `uniform sampler2D uPath; uniform vec4 uCoil; uniform vec2 uSpan; attribute vec3 aRow; varying float vAge; varying vec3 vSide;
vec3 centre(float lap) {
  float place = lap * ${STEPS_PER_LAP.toFixed(1)}; int low = int(place);
  vec2 at = mix(texelFetch(uPath, ivec2(low, 0), 0).xy, texelFetch(uPath, ivec2(low + 1, 0), 0).xy, fract(place));
  float turn = lap * ${(FULL_TURN * GYRO_TURNS_PER_LAP).toFixed(4)}, phi = uCoil.y + lap * ${FULL_TURN.toFixed(5)} * uCoil.w;
  float r = at.x + uCoil.x * cos(turn);
  return vec3(sin(phi) * r, at.y + uCoil.w * uCoil.x * sin(turn), cos(phi) * r);
}
void main() {
  float lap = mix(uSpan.x, uSpan.y, aRow.x);
  vec3 at = centre(lap), along = normalize(centre(lap + 0.0008) - at);
  vec3 across = normalize(cross(vec3(at.x, 0.0, at.z), along)), up = cross(across, along);
  vec3 side = across * aRow.y + up * aRow.z;
  vAge = aRow.x; vSide = normalMatrix * side;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at + side * uCoil.z, 1.0);
}`;
const TRAIL = `uniform vec3 uColor; varying float vAge; varying vec3 vSide;
void main() { vec3 n = normalize(vSide); gl_FragColor = vec4(uColor * (0.7 + 0.45 * max(n.y * 0.6 + n.z * 0.5, 0.0)), smoothstep(0.0, 0.5, vAge)); }`;
const BURN_VERTEX = `uniform float uScale; varying vec2 vSpot; void main() { vSpot = position.xy / ${BURN_SIZE.toFixed(2)}; gl_Position = projectionMatrix * (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(position.xy * uScale, 0.0, 0.0)); }`;
const BURN = `uniform float uAlpha; varying vec2 vSpot; void main() { float r = length(vSpot); float core = exp(-r * r * 26.0), halo = exp(-r * r * 5.0) * (1.0 - smoothstep(0.7, 1.0, r)); gl_FragColor = vec4(mix(vec3(1.0, 0.34, 0.13), vec3(1.0, 0.9, 0.72), core), clamp(halo * 0.75 + core, 0.0, 1.0) * uAlpha); }`;

const ROPE_VERTEX = `uniform vec3 uRope; attribute vec3 aRow; varying vec3 vSide, vLook; varying vec2 vAt;
void main() {
  float phi = aRow.x, psi = aRow.y, lean = phi - uRope.y;
  float r = ${PLASMA.major.toFixed(2)} + uRope.x * cos(lean) + ${ROPE.radius.toFixed(2)} * cos(psi);
  float y = (uRope.x * sin(lean) + ${ROPE.radius.toFixed(2)} * sin(psi)) * ${ROPE.stretch.toFixed(2)};
  float bulge = sqrt(max(0.0, 1.0 - pow(y / ${GLASS_BELLY.height.toFixed(2)}, 2.0)));
  r = min(r, ${GLASS_BELLY.rim.toFixed(2)} + ${GLASS_BELLY.reach.toFixed(2)} * bulge);
  vec4 view = modelViewMatrix * vec4(sin(phi) * r, y, cos(phi) * r, 1.0);
  vSide = normalMatrix * vec3(sin(phi) * cos(psi), sin(psi), cos(phi) * cos(psi)); vLook = -view.xyz; vAt = vec2(phi, psi);
  gl_Position = projectionMatrix * view;
}`;
const ROPE_FRAGMENT = `uniform vec3 uRope; varying vec3 vSide, vLook; varying vec2 vAt;
void main() {
  float rim = 1.0 - abs(dot(normalize(vSide), normalize(vLook)));
  float line = smoothstep(0.93, 1.0, cos((vAt.y - vAt.x) * 3.0));
  vec3 tone = mix(vec3(0.30, 0.17, 0.86), vec3(0.95, 0.86, 1.0), clamp(pow(rim, 3.0) + line * 0.75, 0.0, 1.0));
  gl_FragColor = vec4(tone, uRope.z * clamp(0.34 + 0.6 * pow(rim, 2.0) + line * 0.5, 0.0, 1.0));
}`;

const KINK_CONTACT = cylinderPoint(GLASS_BELLY.rim + GLASS_BELLY.reach, 0, KINK_CONTACT_PHI);

type Uniforms = Record<string, { value: unknown }>;

function drawn(vertexShader: string, fragmentShader: string, uniforms: Uniforms): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
}

function withRows(rows: readonly number[], name: string, indices?: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(rows, 3));
  geometry.setAttribute(name, new Float32BufferAttribute(rows, 3));
  if (indices) geometry.setIndex(indices);
  return geometry;
}

function trailGeometry(): BufferGeometry {
  const rows: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= TRAIL_STEPS; row += 1) {
    for (let side = 0; side < TRAIL_SIDES; side += 1) {
      const turn = (side / TRAIL_SIDES) * FULL_TURN;
      rows.push(row / TRAIL_STEPS, Math.cos(turn), Math.sin(turn));
      if (row === TRAIL_STEPS) continue;
      const a = row * TRAIL_SIDES + side;
      const b = row * TRAIL_SIDES + ((side + 1) % TRAIL_SIDES);
      indices.push(a, b, a + TRAIL_SIDES, b, b + TRAIL_SIDES, a + TRAIL_SIDES);
    }
  }
  return withRows(rows, 'aRow', indices);
}

function ropeGeometry(): BufferGeometry {
  const { steps, sides } = ROPE;
  const rows: number[] = [];
  const indices: number[] = [];
  for (let step = 0; step <= steps; step += 1) {
    for (let side = 0; side <= sides; side += 1) {
      rows.push((step / steps) * FULL_TURN, (side / sides) * FULL_TURN, 0);
      if (step === steps || side === sides) continue;
      const a = step * (sides + 1) + side;
      const b = a + sides + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return withRows(rows, 'aRow', indices);
}

function burnGeometry(): BufferGeometry {
  const s = BURN_SIZE;
  return withRows([-s, -s, 0, s, -s, 0, s, s, 0, -s, s, 0], 'aRow', [0, 1, 2, 0, 2, 3]);
}

class Trail {
  readonly meshes: readonly Mesh<BufferGeometry, ShaderMaterial | MeshBasicMaterial>[];
  private readonly species: Species;
  private readonly path = new DataTexture(
    new Float32Array(PATH_POINTS * 4),
    PATH_POINTS,
    1,
    RGBAFormat,
    FloatType,
  );
  private readonly span = { value: [0, 0] };
  private readonly burnt = { value: 0 };
  private readonly coil: { value: number[] };
  private shown: PairPath | null = null;

  constructor(species: Species, row: BufferGeometry, group: Group) {
    this.species = species;
    this.path.minFilter = this.path.magFilter = NearestFilter;
    const { id, travel, color, width, head } = species;
    this.coil = { value: [GYRO_RADIUS_M[id], 0, width, travel] };
    const tube = drawn(TRAIL_VERTEX, TRAIL, {
      uColor: { value: ink(color) },
      uPath: { value: this.path },
      uCoil: this.coil,
      uSpan: this.span,
    });
    tube.depthWrite = true;
    const burn = drawn(BURN_VERTEX, BURN, { uAlpha: this.burnt, uScale: { value: 1 } });
    burn.depthTest = false;
    this.meshes = [
      new Mesh(row, tube),
      new Mesh(
        new SphereGeometry(head, 20, 14),
        new MeshBasicMaterial({ color, toneMapped: false }),
      ),
      new Mesh(burnGeometry(), burn),
    ];
    this.meshes.forEach((mesh, index) => {
      mesh.renderOrder = 4 + index;
      mesh.frustumCulled = false;
      group.add(mesh);
    });
  }

  private follow(path: PairPath): void {
    if (path === this.shown) return;
    this.shown = path;
    const { id } = this.species;
    const data = this.path.image.data as Float32Array;
    const last = path.centres.length - 1;
    for (let index = 0; index < PATH_POINTS; index += 1) {
      const centre = guidingCentre(id, path, Math.min(index, last) / STEPS_PER_LAP);
      data[index * 4] = axisDistance(centre);
      data[index * 4 + 1] = centre[1];
    }
    this.coil.value[1] = toroidalAngle(guidingCentre(id, path, 0));
    this.path.needsUpdate = true;
  }

  run({ path, lap, contactGlow }: ParticleState): void {
    this.follow(path);
    const now = Math.min(lap, path.laps - 1 / STEPS_PER_LAP);
    this.span.value = [Math.max(0, now - TRAIL_LAPS), now];
    this.burnt.value = contactGlow;
    const [, head, burn] = this.meshes;
    if (!head || !burn) return;
    head.position.set(...chargePoint(this.species.id, path, now));
    burn.visible = contactGlow > 0;
    burn.position.copy(head.position);
  }

  setShown(shown: boolean): void {
    this.meshes.slice(0, 2).forEach((mesh) => (mesh.visible = shown));
  }

  dispose(): void {
    this.path.dispose();
    this.meshes.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
  }
}

function fieldLines(): BufferGeometry {
  const seeds: number[] = [];
  const angles: number[] = [];
  for (let line = 0; line < LINES; line += 1) {
    const theta = (line / LINES) * FULL_TURN;
    for (let step = 0; step < LINE_STEPS; step += 1) {
      angles.push(
        (step / LINE_STEPS) * FULL_TURN,
        0,
        0,
        ((step + 1) / LINE_STEPS) * FULL_TURN,
        0,
        0,
      );
      seeds.push(theta, 0.47, 0, theta, 0.47, 0);
    }
  }
  const geometry = withRows(angles, 'aRow');
  geometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 3));
  return geometry;
}

function specks(): BufferGeometry {
  const list = Array.from({ length: SPECKS }, (_, index) => index);
  const angles = list.flatMap((index) => [((index * 0.618) % 1) * FULL_TURN, 0, 0]);
  const seeds = list.flatMap((index) => [
    ((index * 0.381) % 1) * FULL_TURN,
    0.1 + 0.34 * ((index * 0.755) % 1),
    index % 2 ? 1 : -1,
  ]);
  const geometry = withRows(angles, 'aRow');
  geometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 3));
  return geometry;
}

function glassGeometry(): BufferGeometry {
  const chamber = offset(tileWall, () => 0.01);
  const [r, top] = chamber.at(-1) ?? [0, 1];
  const belly = sampled(12, (t): Point => {
    const share = 1 - 2 * t;
    return [r + (2.47 - r) * Math.sqrt(1 - share * share), share * top];
  });
  return revolve([...chamber, ...belly.slice(1)], { from: 0, to: FULL_TURN, segments: 96 });
}

export function buildParticles(): ParticleView {
  const group = new Group();
  const twist = { value: 0 };
  const time = { value: 0 };
  const tone = { glass: ink(INK.glass), lines: ink(INK.lines) };
  const level = {
    glass: { value: INK.glassLevel },
    line: { value: INK.line },
    speck: { value: INK.speck },
  };
  const field = (alpha: { value: number }) =>
    drawn(FIELD_VERTEX, FIELD, {
      uColor: { value: tone.lines },
      uAlpha: alpha,
      uTwist: twist,
      uTime: time,
    });
  const glass = new Mesh(
    glassGeometry(),
    drawn(LOOK_VERTEX, GLASS, { uColor: { value: tone.glass }, uAlpha: level.glass }),
  );
  const lines = new LineSegments(fieldLines(), field(level.line));
  const dust = new Points(specks(), field(level.speck));
  const ghosts = [glass, lines, dust];
  ghosts.forEach((ghost, index) => {
    ghost.frustumCulled = false;
    ghost.renderOrder = index;
    group.add(ghost);
  });
  const shape = { value: [0, 0, 1] };
  const rope = new Mesh(ropeGeometry(), drawn(ROPE_VERTEX, ROPE_FRAGMENT, { uRope: shape }));
  const calm = { value: [0, 0, CALM_LEVEL] };
  const ghostRope = new Mesh(rope.geometry, drawn(ROPE_VERTEX, ROPE_FRAGMENT, { uRope: calm }));
  rope.material.depthWrite = true;
  [ghostRope, rope].forEach((mesh, index) => {
    mesh.material.side = FrontSide;
    mesh.frustumCulled = false;
    mesh.renderOrder = 4 + index;
    group.add(mesh);
  });
  const kinkGlow = { value: 0 };
  const kinkBurn = new Mesh(
    burnGeometry(),
    drawn(BURN_VERTEX, BURN, { uAlpha: kinkGlow, uScale: { value: KINK_BURN_SCALE } }),
  );
  kinkBurn.material.depthTest = false;
  kinkBurn.frustumCulled = false;
  kinkBurn.renderOrder = 7;
  kinkBurn.position.set(...KINK_CONTACT);
  group.add(kinkBurn);
  const row = trailGeometry();
  const trails = SPECIES.map((species) => new Trail(species, row, group));
  const buckled = [ghostRope, rope, kinkBurn];
  const pair = trails.flatMap(({ meshes }) => meshes);
  return {
    group,
    drawn: { glass, lines, specks: dust, buckled, pair },
    set(state) {
      twist.value = state.twist;
      const buckles = state.path.outcome === 'kink';
      trails.forEach((trail) => {
        trail.run(state);
        trail.setShown(!buckles);
      });
      ghosts.slice(1).forEach((ghost) => (ghost.visible = !buckles));
      buckled.forEach((mesh) => (mesh.visible = buckles));
      if (!buckles) return;
      const grown = Math.min(1, state.lap / state.path.laps) ** 2;
      shape.value = [ROPE.reach * grown, KINK_CONTACT_PHI, 1];
      kinkGlow.value = state.contactGlow;
    },
    setTime(seconds) {
      time.value = seconds;
    },
    dispose() {
      [...ghosts, ...buckled].forEach(({ geometry, material }) => {
        geometry.dispose();
        material.dispose();
      });
      trails.forEach((trail) => trail.dispose());
    },
  };
}
