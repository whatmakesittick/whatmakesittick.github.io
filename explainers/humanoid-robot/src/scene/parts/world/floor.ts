import { PlaneGeometry, RepeatWrapping } from 'three';
import type { Mesh, Texture } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf, meshOf, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { painted } from './canvas';
import { PAINTED, POOLS } from './hall';
import { inject } from './xray';

const FLOOR_WIDTH = 110;
const FLOOR_DEPTH = 120;
const FLOOR_Z = -8;
const TILE_METRES = 6;
const TILE_PIXELS = 256;
const JOINT = 1.5;
const BLOTS = 70;
const GRAIN = 10;
const POOL_STOPS = [
  [0, 1],
  [0.35, 0.72],
  [0.7, 0.28],
  [1, 0],
] as const;
const SPILL_RADIUS = 4.5;
const SPILL_GLOW = 0.12;
const GLOW = { dark: 0.75, light: 0.12 } as const;
const REFLECTION = { dark: 0.03, light: 0.04 } as const;
const ROUGHNESS = 0.36;
const LAMP_GLARE = 'reflectedLight.directSpecular *= 0.040;';
const SEED = 7;

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function spot(
  paint: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  stops: readonly (readonly [number, string])[],
): void {
  const gradient = paint.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([at, color]) => gradient.addColorStop(at, color));
  paint.fillStyle = gradient;
  paint.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function glowSpot(paint: CanvasRenderingContext2D, x: number, y: number, r: number, k: number) {
  spot(
    paint,
    x,
    y,
    r,
    POOL_STOPS.map(([at, share]) => [at, `rgba(255,255,255,${share * k})`] as const),
  );
}

function paintPools(paint: CanvasRenderingContext2D, width: number, height: number): void {
  const { minX, minZ, pixelsPerMetre: scale } = PAINTED;
  paint.fillRect(0, 0, width, height);
  paint.globalCompositeOperation = 'lighter';
  POOLS.forEach(({ x, z, radius, glow }) => {
    const [px, py] = [(x - minX) * scale, (z - minZ) * scale];
    glowSpot(paint, px, py, radius * scale, glow);
    if (x === 0) glowSpot(paint, px, py, SPILL_RADIUS * scale, SPILL_GLOW);
  });
  paint.globalCompositeOperation = 'source-over';
  paint.lineWidth = 2;
  paint.strokeRect(0, 0, width, height);
}

function paintConcrete(paint: CanvasRenderingContext2D, size: number): void {
  const next = random(SEED);
  paint.fillStyle = '#e4e4e4';
  paint.fillRect(0, 0, size, size);
  for (let i = 0; i < BLOTS; i += 1) {
    const [x, y, r] = [next() * size, next() * size, 8 + next() * 40];
    const tone = next() < 0.5 ? '0,0,0' : '255,255,255';
    spot(paint, x, y, r, [
      [0, `rgba(${tone},${0.02 + next() * 0.035})`],
      [1, `rgba(${tone},0)`],
    ]);
  }
  const pixels = paint.getImageData(0, 0, size, size);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const shift = (next() - 0.5) * GRAIN;
    for (let channel = i; channel < i + 3; channel += 1) data[channel] += shift;
  }
  paint.putImageData(pixels, 0, 0);
  paint.fillStyle = 'rgba(0,0,0,0.4)';
  paint.fillRect(0, 0, size, JOINT);
  paint.fillRect(0, 0, JOINT, size);
}

export function buildFloor(context: PartContext): Mesh {
  const { tracker, scheme } = context;
  const colors = schemeColors(scheme);
  const { minX, maxX, minZ, maxZ, pixelsPerMetre: scale } = PAINTED;
  const [width, depth] = [maxX - minX, maxZ - minZ];
  const laid = (texture: Texture, across: number, along: number): Texture => {
    texture.repeat.set(FLOOR_WIDTH / across, FLOOR_DEPTH / along);
    texture.offset.set(
      (-FLOOR_WIDTH / 2 - minX) / across,
      (maxZ - FLOOR_DEPTH / 2 - FLOOR_Z) / along,
    );
    return tracker.track(texture);
  };
  const pools = laid(painted(width * scale, depth * scale, paintPools), width, depth);
  const concrete = laid(painted(TILE_PIXELS, TILE_PIXELS, paintConcrete), TILE_METRES, TILE_METRES);
  concrete.wrapS = concrete.wrapT = RepeatWrapping;
  concrete.anisotropy = 8;
  const material = materialOf(context, WORLD_GROUP, {
    ...FINISH.concrete,
    roughness: ROUGHNESS,
    envMap: context.environment,
    envMapIntensity: REFLECTION[scheme],
    color: colors.hallFloor,
    map: concrete,
    emissive: colors.lightPool,
    emissiveMap: pools,
    emissiveIntensity: GLOW[scheme],
  });
  chainShaderPatch(material, 'hallFloorGlare', (shader) => {
    shader.fragmentShader = inject(shader.fragmentShader, 'lights_fragment_end', LAMP_GLARE);
  });
  const geometry = new PlaneGeometry(FLOOR_WIDTH, FLOOR_DEPTH)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, FLOOR_Z);
  return meshOf(context, geometry, material);
}
