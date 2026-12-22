import {
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { BufferGeometry, Group, Mesh } from 'three';
import { smoothstep } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered, meshOf } from '@core/scene/meshes';
import { BENCH, FLOOR_Y, MOUTH_MODEL, RESERVOIR, WALL_Z } from '../../model/layout';
import { THEME } from '../../theme';
import { slab } from '../geometry/solids';
import { Batch, namedGroup } from './context';
import type { PartContext } from './context';

const FLOOR = { width: 60, depth: 30, tileM: 2.4, planks: 12, px: 512 } as const;
const WALL = { width: 60, height: 30, cells: [120, 60] as const };
const POOL = { x: 0, y: 2.4, radius: 6.5, lift: 1.32, edge: 0.82 } as const;
const PLANK_SHADES = [1, 0.9, 1.07, 0.95, 1.03, 0.86];
const SEAM_PX = 3;
const GRAIN_LINES = 70;
const SKIRTING = { height: 0.16, depth: 0.03 } as const;

const SHADOWS: readonly (readonly [x: number, z: number, width: number, depth: number])[] = [
  [0, 0.05, 6.4, 1.8],
  [RESERVOIR.centre[0], RESERVOIR.centre[2], 1.6, 1.2],
  [2.55, -0.05, 0.9, 0.9],
];
const STATION_SHADOWS = {
  mouth: [MOUTH_MODEL.centre[0], MOUTH_MODEL.centre[2], 1.1, 0.8],
  bench: [(BENCH.x.principal8 + BENCH.x.trumpet8) / 2, BENCH.z, 1.9, 0.9],
} as const;

function shade(color: string, factor: number): string {
  return `#${new Color(color).multiplyScalar(factor).getHexString()}`;
}

function paintPlanks(context: CanvasRenderingContext2D): void {
  const width = FLOOR.px / FLOOR.planks;
  for (let plank = 0; plank < FLOOR.planks; plank += 1) {
    context.fillStyle = shade(THEME.floor, PLANK_SHADES[plank % PLANK_SHADES.length]);
    context.fillRect(0, plank * width, FLOOR.px, width);
    context.fillStyle = shade(THEME.floor, 0.62);
    context.fillRect(0, plank * width, FLOOR.px, SEAM_PX);
    context.fillRect((plank * 197) % FLOOR.px, plank * width, SEAM_PX, width);
  }
  context.fillStyle = 'rgba(0,0,0,0.07)';
  for (let line = 0; line < GRAIN_LINES; line += 1) {
    context.fillRect((line * 131) % FLOOR.px, (line * 53) % FLOOR.px, 90, 1);
  }
}

function plankTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = FLOOR.px;
  canvas.height = FLOOR.px;
  const context = canvas.getContext('2d');
  if (context) paintPlanks(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(FLOOR.width / FLOOR.tileM, FLOOR.depth / FLOOR.tileM);
  texture.anisotropy = 4;
  return texture;
}

function wallGeometry(): BufferGeometry {
  const geometry = new PlaneGeometry(WALL.width, WALL.height, ...WALL.cells);
  geometry.translate(0, WALL.height / 2, WALL_Z);
  const positions = geometry.getAttribute('position');
  const colors: number[] = [];
  for (let index = 0; index < positions.count; index += 1) {
    const reach = Math.hypot(positions.getX(index) - POOL.x, positions.getY(index) - POOL.y);
    const near = 1 - smoothstep(reach / POOL.radius);
    const far = smoothstep(reach, POOL.radius, POOL.radius * 2.2);
    const tone = 1 + (POOL.lift - 1) * near - (1 - POOL.edge) * far;
    colors.push(tone, tone, tone);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

function shadow(
  context: PartContext,
  [x, z, width, depth]: readonly [number, number, number, number],
): Mesh {
  const material = registered(
    context,
    UNDIMMED_GROUP,
    new MeshBasicMaterial({
      map: context.textures.shadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  const geometry = new PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
  const mesh = meshOf(context, geometry, material);
  mesh.position.set(x, FLOOR_Y + 0.004, z);
  return mesh;
}

export interface Room {
  root: Group;
  showStation(station: 'organ' | 'mouth' | 'bench'): void;
}

export function buildRoom(context: PartContext): Room {
  const root = namedGroup('room');
  const floorMap = context.tracker.track(plankTexture());
  const floor = meshOf(
    context,
    new PlaneGeometry(FLOOR.width, FLOOR.depth)
      .rotateX(-Math.PI / 2)
      .translate(0, FLOOR_Y, WALL_Z + FLOOR.depth / 2),
    context.materials.get(UNDIMMED_GROUP, {
      map: floorMap,
      color: '#ffffff',
      roughness: 0.68,
      envMapIntensity: 0.4,
    }),
  );
  const wall = meshOf(
    context,
    wallGeometry(),
    context.materials.get(UNDIMMED_GROUP, {
      color: THEME.wall,
      vertexColors: true,
      roughness: 1,
      envMapIntensity: 0.35,
      emissive: THEME.wall,
      emissiveIntensity: 0.2,
    }),
  );
  root.add(floor, wall);
  new Batch(context)
    .add(
      UNDIMMED_GROUP,
      'oakDark',
      slab(
        -WALL.width / 2,
        WALL.width / 2,
        FLOOR_Y,
        SKIRTING.height,
        WALL_Z,
        WALL_Z + SKIRTING.depth,
      ),
    )
    .flush(root);
  SHADOWS.forEach((spot) => root.add(shadow(context, spot)));
  const mouth = shadow(context, STATION_SHADOWS.mouth);
  const bench = shadow(context, STATION_SHADOWS.bench);
  root.add(mouth, bench);
  return {
    root,
    showStation: (station) => {
      mouth.visible = station === 'mouth';
      bench.visible = station === 'bench';
    },
  };
}
