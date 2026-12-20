import { PlaneGeometry, RepeatWrapping } from 'three';
import type { Mesh, MeshStandardMaterial, Texture } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf, meshOf, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { painted } from './canvas';
import { PAINTED, POOLS } from './hall';

const FLOOR = { width: 110, depth: 120, centreZ: -8 } as const;
const TILE = { metres: 6, pixels: 256, joint: 1.5, blots: 70, grain: 10 } as const;
const POOL_STOPS = [
  [0, 1],
  [0.35, 0.72],
  [0.7, 0.28],
  [1, 0],
] as const;
const SPILL = { radius: 4.5, glow: 0.12 } as const;
const GLOW = { dark: 0.75, light: 0.12 } as const;
const POLISH = { roughness: 0.36 } as const;
const REFLECTION = { dark: 0.03, light: 0.04 } as const;
const LAMP_GLARE = 0.04;
const LIGHTS_END = '#include <lights_fragment_end>';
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

function glowSpot(paint: CanvasRenderingContext2D, x: number, y: number, r: number, k: number) {
  const gradient = paint.createRadialGradient(x, y, 0, x, y, r);
  POOL_STOPS.forEach(([at, share]) => gradient.addColorStop(at, `rgba(255,255,255,${share * k})`));
  paint.fillStyle = gradient;
  paint.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function paintPools(paint: CanvasRenderingContext2D, width: number, height: number): void {
  const { minX, minZ, pixelsPerMetre: scale } = PAINTED;
  paint.fillStyle = '#000';
  paint.fillRect(0, 0, width, height);
  paint.globalCompositeOperation = 'lighter';
  POOLS.forEach(({ x, z, radius, glow }) => {
    const [px, py] = [(x - minX) * scale, (z - minZ) * scale];
    glowSpot(paint, px, py, radius * scale, glow);
    if (x === 0) glowSpot(paint, px, py, SPILL.radius * scale, SPILL.glow);
  });
  paint.globalCompositeOperation = 'source-over';
  paint.strokeStyle = '#000';
  paint.lineWidth = 2;
  paint.strokeRect(0, 0, width, height);
}

function poolTexture(): Texture {
  const { minX, maxX, minZ, maxZ, pixelsPerMetre: scale } = PAINTED;
  return painted((maxX - minX) * scale, (maxZ - minZ) * scale, paintPools);
}

function paintConcrete(paint: CanvasRenderingContext2D, size: number): void {
  const next = random(SEED);
  paint.fillStyle = '#e4e4e4';
  paint.fillRect(0, 0, size, size);
  for (let i = 0; i < TILE.blots; i += 1) {
    const [x, y, r] = [next() * size, next() * size, 8 + next() * 40];
    const tone = next() < 0.5 ? '0,0,0' : '255,255,255';
    const gradient = paint.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, `rgba(${tone},${0.02 + next() * 0.035})`);
    gradient.addColorStop(1, `rgba(${tone},0)`);
    paint.fillStyle = gradient;
    paint.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const pixels = paint.getImageData(0, 0, size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const shift = (next() - 0.5) * TILE.grain;
    pixels.data[i] += shift;
    pixels.data[i + 1] += shift;
    pixels.data[i + 2] += shift;
  }
  paint.putImageData(pixels, 0, 0);
  paint.fillStyle = 'rgba(0,0,0,0.4)';
  paint.fillRect(0, 0, size, TILE.joint);
  paint.fillRect(0, 0, TILE.joint, size);
}

function concreteTexture(): Texture {
  const texture = painted(TILE.pixels, TILE.pixels, paintConcrete);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function floorGeometry(): PlaneGeometry {
  const geometry = new PlaneGeometry(FLOOR.width, FLOOR.depth);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, FLOOR.centreZ);
  const { minX, maxX, minZ, maxZ } = PAINTED;
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(
      i,
      (position.getX(i) - minX) / (maxX - minX),
      (maxZ - position.getZ(i)) / (maxZ - minZ),
    );
  }
  return geometry;
}

function tiled(texture: Texture): Texture {
  const { minX, maxX, minZ, maxZ } = PAINTED;
  texture.repeat.set((maxX - minX) / TILE.metres, (maxZ - minZ) / TILE.metres);
  return texture;
}

function softGlare(material: MeshStandardMaterial): MeshStandardMaterial {
  return chainShaderPatch(material, 'hallFloorGlare', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      LIGHTS_END,
      `${LIGHTS_END}\nreflectedLight.directSpecular *= ${glslFloat(LAMP_GLARE, 3)};`,
    );
  });
}

export function buildFloor(context: PartContext): Mesh {
  const { tracker, scheme } = context;
  const colors = schemeColors(scheme);
  const pools = tracker.track(poolTexture());
  const concrete = tracker.track(tiled(concreteTexture()));
  const material = materialOf(context, WORLD_GROUP, {
    ...FINISH.concrete,
    ...POLISH,
    envMap: context.environment,
    envMapIntensity: REFLECTION[scheme],
    color: colors.hallFloor,
    map: concrete,
    emissive: colors.lightPool,
    emissiveMap: pools,
    emissiveIntensity: GLOW[scheme],
  });
  const floor = meshOf(context, floorGeometry(), softGlare(material));
  floor.name = 'hallFloor';
  return floor;
}
