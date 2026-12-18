import {
  CanvasTexture,
  Color,
  DataTexture,
  MeshBasicMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { MeshStandardMaterial } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { THEME } from '../../../theme';
import { materialOf, owned } from '../context';
import type { PartContext } from '../context';
import { hash } from './geometry';

const WALL_TEXTURE_PX = 256;
const SILT_TEXTURE_PX = 128;
const SOFT_TEXTURE_PX = 64;
const SHADOW_OPACITY = 0.5;
const MINERAL = { roughness: 0.9, metalness: 0, envMapIntensity: 0.35 } as const;

export interface ShaftMaterials {
  wall: MeshStandardMaterial;
  paint: MeshStandardMaterial;
  portalPaint: MeshStandardMaterial;
  plug: MeshStandardMaterial;
  wet: MeshStandardMaterial;
  shadow: MeshBasicMaterial;
  softTexture: CanvasTexture;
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

function speckle(
  g: CanvasRenderingContext2D,
  size: number,
  count: number,
  seed: number,
  grain = 7,
): void {
  for (let i = 0; i < count; i++) {
    const tone = hash(seed + i * 3) > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${tone},${tone},${tone},${0.03 + 0.09 * hash(seed + i * 5)})`;
    const r = 1 + grain * hash(seed + i * 7) ** 3;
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
  g.fillStyle = '#e6e4df';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    const [x, y, r] = [hash(i + 300) * size, hash(i + 310) * size, 6 + 22 * hash(i + 320)];
    const tone = hash(i + 330) > 0.5 ? '255,250,240' : '70,60,48';
    const gradient = g.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, `rgba(${tone},${0.08 + 0.1 * hash(i + 340)})`);
    gradient.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = gradient;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  speckle(g, size, 1400, 500, 1);
};

const paintSoft: Painter = (g, size) => {
  g.clearRect(0, 0, size, size);
  const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(0,0,0,1)');
  gradient.addColorStop(0.45, 'rgba(0,0,0,0.7)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
};

function bandTexture(context: PartContext): DataTexture {
  const texture = new DataTexture(new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]), 2, 1);
  texture.needsUpdate = true;
  return context.tracker.track(texture);
}

export function shaftMaterials(context: PartContext): ShaftMaterials {
  const concrete = canvasTexture(context, WALL_TEXTURE_PX, paintConcrete);
  const silt = canvasTexture(context, SILT_TEXTURE_PX, paintSilt);
  const soft = canvasTexture(context, SOFT_TEXTURE_PX, paintSoft);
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
    wet: materialOf(context, UNDIMMED_GROUP, {
      roughness: 0.48,
      metalness: 0,
      envMapIntensity: 0.5,
      color: '#ffffff',
      map: silt,
      vertexColors: true,
    }),
    shadow: owned(
      context,
      UNDIMMED_GROUP,
      new MeshBasicMaterial({
        color: new Color(0, 0, 0),
        map: soft,
        transparent: true,
        depthWrite: false,
        opacity: SHADOW_OPACITY,
      }),
    ),
    softTexture: soft,
    person: materialOf(context, UNDIMMED_GROUP, {
      roughness: 0.75,
      metalness: 0,
      vertexColors: true,
      emissive: '#ffffff',
      emissiveMap: bandTexture(context),
      emissiveIntensity: 1.6,
    }),
  };
}
