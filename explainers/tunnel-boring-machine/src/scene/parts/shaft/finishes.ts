import { CanvasTexture, DataTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import type { MeshStandardMaterial } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { THEME } from '../../../theme';
import { materialOf } from '../context';
import type { PartContext } from '../context';
import { hash } from './geometry';

const WALL_TEXTURE_PX = 256;
const SILT_TEXTURE_PX = 128;
const MINERAL = { roughness: 0.9, metalness: 0, envMapIntensity: 0.35 } as const;

export interface ShaftMaterials {
  wall: MeshStandardMaterial;
  paint: MeshStandardMaterial;
  portalPaint: MeshStandardMaterial;
  plug: MeshStandardMaterial;
  rock: MeshStandardMaterial;
  person: MeshStandardMaterial;
}

type Painter = (g: CanvasRenderingContext2D, size: number, seed: number) => void;

function canvasTexture(context: PartContext, size: number, painter: Painter): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) painter(g, size, size);
  const texture = context.tracker.track(new CanvasTexture(canvas));
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function speckle(g: CanvasRenderingContext2D, size: number, count: number, seed: number): void {
  for (let i = 0; i < count; i++) {
    const tone = hash(seed + i * 3) > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${tone},${tone},${tone},${0.03 + 0.09 * hash(seed + i * 5)})`;
    const r = 1 + 7 * hash(seed + i * 7) ** 3;
    g.fillRect(hash(seed + i * 11) * size, hash(seed + i * 13) * size, r, r);
  }
}

const paintConcrete: Painter = (g, size) => {
  g.fillStyle = '#ecebe7';
  g.fillRect(0, 0, size, size);
  speckle(g, size, 1400, 17);
  for (let i = 0; i < 26; i++) {
    const x = hash(i + 40) * size;
    const top = hash(i + 60) > 0.5 ? 0 : size / 2;
    g.fillStyle = `rgba(70,66,60,${0.04 + 0.08 * hash(i + 80)})`;
    g.fillRect(x, top + 2, 2 + 9 * hash(i + 90), 18 + 90 * hash(i + 100));
  }
  for (const row of [0, size / 2]) {
    g.fillStyle = 'rgba(60,58,54,0.55)';
    g.fillRect(0, row, size, 3);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(0, row + 3, size, 2);
  }
  g.fillStyle = 'rgba(60,58,54,0.3)';
  g.fillRect(0, 0, 2, size);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      g.fillStyle = 'rgba(40,38,36,0.6)';
      g.fillRect(((col + 0.5) / 6) * size, ((row + 0.5) / 4) * size, 3, 3);
    }
  }
};

const paintSilt: Painter = (g, size) => {
  g.fillStyle = '#d8d6d0';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(40,38,34,${0.05 + 0.1 * hash(i + 300)})`;
    g.beginPath();
    g.arc(hash(i + 310) * size, hash(i + 320) * size, 4 + 16 * hash(i + 330), 0, Math.PI * 2);
    g.fill();
  }
  speckle(g, size, 1800, 500);
};

function bandTexture(context: PartContext): DataTexture {
  const texture = new DataTexture(new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]), 2, 1);
  texture.needsUpdate = true;
  return context.tracker.track(texture);
}

export function shaftMaterials(context: PartContext): ShaftMaterials {
  const concrete = canvasTexture(context, WALL_TEXTURE_PX, paintConcrete);
  const silt = canvasTexture(context, SILT_TEXTURE_PX, paintSilt);
  const painted = { roughness: 0.62, metalness: 0.15, envMapIntensity: 0.7, vertexColors: true };
  return {
    wall: materialOf(context, UNDIMMED_GROUP, {
      ...MINERAL,
      color: THEME.shaftConcrete,
      map: concrete,
      vertexColors: true,
    }),
    paint: materialOf(context, UNDIMMED_GROUP, { ...painted }),
    portalPaint: materialOf(context, 'portal', { ...painted, roughness: 0.5 }),
    plug: materialOf(context, 'portal', {
      ...MINERAL,
      color: THEME.strengthened,
      map: silt,
      vertexColors: true,
    }),
    rock: materialOf(context, UNDIMMED_GROUP, {
      ...MINERAL,
      color: THEME.strengthened,
      map: silt,
      vertexColors: true,
    }),
    person: materialOf(context, UNDIMMED_GROUP, {
      roughness: 0.75,
      metalness: 0,
      vertexColors: true,
      emissive: '#ffffff',
      emissiveMap: bandTexture(context),
      emissiveIntensity: 0.55,
    }),
  };
}
