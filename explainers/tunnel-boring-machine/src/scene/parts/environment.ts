import { CanvasTexture, Color, EquirectangularReflectionMapping, SRGBColorSpace } from 'three';
import type { Material, MeshStandardMaterial, Object3D, Texture } from 'three';
import type { ResourceTracker } from '@core/scene/resources';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import { THEME } from '../../theme';

const SIZE = { width: 128, height: 64 } as const;
const CLEAR = 'rgba(0, 0, 0, 0)';
const HORIZON_SHARE = 0.5;
const SHADE = '#000000';

interface Spot {
  readonly u: number;
  readonly v: number;
  readonly radius: number;
}

const LAMP_SPOTS: readonly Spot[] = [
  { u: 0.04, v: 0.4, radius: 4 },
  { u: 0.21, v: 0.34, radius: 5 },
  { u: 0.37, v: 0.42, radius: 3 },
  { u: 0.55, v: 0.36, radius: 5 },
  { u: 0.71, v: 0.41, radius: 3 },
  { u: 0.88, v: 0.33, radius: 4 },
  { u: 0.3, v: 0.12, radius: 8 },
  { u: 0.8, v: 0.16, radius: 7 },
];

function blend(from: string, to: string, share: number): string {
  return new Color(from).lerp(new Color(to), share).getStyle();
}

const BANDS: Readonly<Record<Scheme, readonly string[]>> = {
  dark: [THEME.fill, blend(THEME.fill, SHADE, 0.35), blend(THEME.slurry, SHADE, 0.5)],
  light: [THEME.sky, THEME.fill, THEME.mud],
};

const SPOT_ALPHA: Readonly<Record<Scheme, number>> = { dark: 1, light: 0.35 };

function paintBands(context: CanvasRenderingContext2D): void {
  const [top, horizon, bottom] = BANDS[activeScheme()];
  const fill = context.createLinearGradient(0, 0, 0, SIZE.height);
  fill.addColorStop(0, top);
  fill.addColorStop(HORIZON_SHARE, horizon);
  fill.addColorStop(1, bottom);
  context.fillStyle = fill;
  context.fillRect(0, 0, SIZE.width, SIZE.height);
}

function paintLamp(context: CanvasRenderingContext2D, { u, v, radius }: Spot): void {
  const x = u * SIZE.width;
  const y = v * SIZE.height;
  const glow = context.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.3, THEME.lampWarm);
  glow.addColorStop(1, CLEAR);
  context.fillStyle = glow;
  context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

export function tunnelEnvironment(tracker: ResourceTracker): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE.width;
  canvas.height = SIZE.height;
  const context = canvas.getContext('2d');
  if (context) {
    paintBands(context);
    context.globalAlpha = SPOT_ALPHA[activeScheme()];
    LAMP_SPOTS.forEach((spot) => paintLamp(context, spot));
  }
  const texture = tracker.track(new CanvasTexture(canvas));
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function reflective(material: Material): material is MeshStandardMaterial {
  return 'isMeshStandardMaterial' in material && (material as MeshStandardMaterial).envMap === null;
}

export function applyEnvironment(root: Object3D, texture: Texture | null): void {
  if (!texture) return;
  root.traverse((object) => {
    if (!('material' in object)) return;
    const materials = [object.material].flat() as Material[];
    materials.filter(reflective).forEach((material) => (material.envMap = texture));
  });
}
