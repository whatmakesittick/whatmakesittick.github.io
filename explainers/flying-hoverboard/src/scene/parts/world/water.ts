import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector4,
} from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import { WATER_Y, riverCentreZ } from '../../../model/layout';
import { gridIndex, ROWS } from './grid';
import { LOOK, PALETTE } from './look';
import type { WorldTextures } from './paint/textures';
import { placeRim } from './rim';
import type { RimUniforms } from './rim';
import { RIVER_MAP, WATER_EDGE } from './site';
import { tone } from './sky';
import { WATER_FRAGMENT, WATER_VERTEX } from './waterShader';

export interface WakeInput {
  spot: readonly [x: number, z: number];
  strength: number;
  velocity: readonly [x: number, z: number];
  rim: readonly [x: number, z: number, height: number];
}

export interface Water {
  mesh: Mesh;
  setWake(wake: WakeInput): void;
  advance(deltaSeconds: number): void;
}

const COLUMNS = [-WATER_EDGE, 0, WATER_EDGE];
const STILL = 0.05;
const TIME_WRAP = 3600;
const OFFSET = { factor: 1, units: 4 } as const;
const BODY_LIFT = 0.92;

function waterGeometry(): BufferGeometry {
  const positions: number[] = [];
  const offsets: number[] = [];
  ROWS.forEach((x) => {
    const centre = riverCentreZ(x);
    COLUMNS.forEach((offset) => {
      positions.push(x, WATER_Y, centre + offset);
      offsets.push(offset);
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('offset', new BufferAttribute(new Float32Array(offsets), 1));
  geometry.setIndex(gridIndex(ROWS.length, COLUMNS.length));
  geometry.computeBoundingSphere();
  return geometry;
}

function lit(hex: string, light: number): Color {
  return new Color(hex).multiplyScalar(light);
}

function waterUniforms(textures: WorldTextures, rim: RimUniforms) {
  const span = RIVER_MAP.x[1] - RIVER_MAP.x[0];
  return {
    ...UniformsUtils.clone(UniformsLib.fog),
    ...rim,
    uRipples: { value: textures.ripples },
    uRiver: { value: textures.river },
    uRiverRange: {
      value: new Vector4(
        RIVER_MAP.x[0],
        1 / span,
        RIVER_MAP.halfWidth,
        1 / (2 * RIVER_MAP.halfWidth),
      ),
    },
    uTime: { value: 0 },
    uWake: { value: new Vector4() },
    uHeading: { value: new Vector2(1, 0) },
    uBody: { value: lit(PALETTE.water, BODY_LIFT) },
    uZenith: { value: new Color(PALETTE.zenith) },
    uHorizon: { value: new Color(PALETTE.horizon) },
    uBand: { value: tone(LOOK.sky.band, LOOK.sky.bandStrength) },
    uLine: { value: tone(LOOK.sky.line, LOOK.sky.lineStrength) },
    uHeel: { value: lit(PALETTE.rock, LOOK.wallLight) },
    uToe: { value: lit(PALETTE.forest, LOOK.wallLight) },
    uFoam: { value: new Color(LOOK.foam) },
    uWarm: { value: new Color(LOOK.windows).multiplyScalar(LOOK.windowGlow) },
  };
}

export function createWater(
  materials: MaterialLibrary,
  tracker: ResourceTracker,
  textures: WorldTextures,
  rim: RimUniforms,
): Water {
  const uniforms = waterUniforms(textures, rim);
  const material = tracker.track(
    new ShaderMaterial({
      uniforms,
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      fog: true,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: OFFSET.factor,
      polygonOffsetUnits: OFFSET.units,
    }),
  );
  materials.register('gorge', material);
  const mesh = new Mesh(tracker.track(waterGeometry()), material);
  mesh.name = 'river';
  return {
    mesh,
    setWake(wake) {
      const { spot, strength, velocity } = wake;
      const speed = Math.hypot(...velocity);
      uniforms.uWake.value.set(spot[0], spot[1], strength, speed);
      if (speed > STILL) uniforms.uHeading.value.set(velocity[0] / speed, velocity[1] / speed);
      placeRim(rim, wake.rim);
    },
    advance(deltaSeconds) {
      uniforms.uTime.value = (uniforms.uTime.value + deltaSeconds) % TIME_WRAP;
    },
  };
}
