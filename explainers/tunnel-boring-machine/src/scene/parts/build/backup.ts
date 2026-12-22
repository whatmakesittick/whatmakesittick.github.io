import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import type { BufferGeometry, ColorRepresentation, Texture } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered, meshOf } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import { SOIL_IDS } from '../../../ids';
import type { SoilId } from '../../../ids';
import { BACKUP } from '../../../model/layout';
import { SOIL_COLORS, THEME } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf, merged, namedGroup } from '../context';
import type { PartContext } from '../context';
import { PAINT, at, bar, box, lampBox, rgb, rod } from './geometry';
import type { Rgb } from './geometry';
import { R_IN } from './segments';
import { dashTexture, gratingTexture } from './textures';

const COLUMN_X = 3.2;
const UPPER = 0.9;
const LOWER = -2.6;
const BRIDGE_Y = -1.5;
const TOP_Y = 3.6;
const PIPES = [
  [-4.75, -4.3],
  [-4.2, -4.95],
] as const;
const PIPE_R = BACKUP.pipeDiameter / 2;
const PIPE_FRONT = -17.5;
const BRIDGE_END = BACKUP.bridge[1];
const FRAME = rgb('#4d5a66');
const RAIL = rgb('#d8a92b');
const DARK = rgb('#2a2e33');
const CABIN = rgb('#c9cdd0');
const TANK = rgb('#8a9399');
const DASH_SPEED = 0.9;
const DISCHARGE_GAIN = 1.6;

type Item = readonly [
  axis: number,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number,
  tone: Rgb,
];

function item([axis, x, y, z, a, b, c, tone]: Item): BufferGeometry {
  if (!axis) return box([a, b, c], [x, y, z], tone);
  const d = [0, 0, 0];
  d[axis - 1] = b / 2;
  return rod(at(x - d[0], y - d[1], z - d[2]), at(x + d[0], y + d[1], z + d[2]), a, tone, c);
}

function kit(g: number, z0: number): Item[] {
  const items: Item[] = g
    ? []
    : [
        [0, -2.6, UPPER + 1.25, z0 - 5, 3.4, 2.5, 6, CABIN],
        [0, -2.6, UPPER + 1.6, z0 - 5, 3.44, 0.85, 5.4, rgb('#24384a')],
        [0, -2.6, UPPER + 2.54, z0 - 5, 3.56, 0.08, 6.16, DARK],
      ];
  for (let k = 0; k < 4; k += 1) {
    const z = z0 - 9 - k * 3.4;
    items.push(
      [0, 4.3, LOWER + 0.95, z0 - 3 - k * 1.3, 0.7, 1.9, 1.2, CABIN],
      g % 2
        ? [1, 2.2, UPPER + 1.2, z, 0.85, 2.3, 14, TANK]
        : [0, 2.4, UPPER + 0.85, z, 1.4, 1.7, 2.2, TANK],
    );
    if (g && k % 2) items.push([2, -2, UPPER + 1.6, z, 1.4, 2, 14, g > 1 ? rgb('#a4462e') : TANK]);
  }
  return items;
}

function railing(x: number, y: number, z0: number, z1: number, parts: BufferGeometry[]) {
  parts.push(bar(at(x, y + 1.1, z0), at(x, y + 1.1, z1), 0.05, 0.05, RAIL));
  for (let z = z0; z >= z1 - 1e-3; z -= 5.5)
    parts.push(bar(at(x, y, z), at(x, y + 1.1, z), 0.05, 0.05, RAIL));
}

function gantry(z0: number, z1: number, parts: BufferGeometry[]) {
  for (let z = z0; z >= z1 - 1e-3; z -= 5.5) {
    [-1, 1].forEach((s) => {
      const x = s * COLUMN_X;
      const foot = -Math.sqrt(R_IN * R_IN - x * x) + 0.34;
      parts.push(
        bar(at(x, foot, z), at(x, TOP_Y, z), 0.32, 0.32, FRAME),
        box([0.5, 0.4, 1.4], [x, foot - 0.05, z], DARK),
        bar(at(x, LOWER - 0.15, z), at(s * 5.9, LOWER - 0.15, z), 0.22, 0.3, FRAME),
      );
    });
    parts.push(
      bar(at(-5.4, UPPER - 0.18, z), at(5.4, UPPER - 0.18, z), 0.24, 0.34, FRAME),
      bar(at(-COLUMN_X, TOP_Y, z), at(COLUMN_X, TOP_Y, z), 0.3, 0.4, FRAME),
    );
  }
  [-1, 1].forEach((s) => {
    [UPPER - 0.18, TOP_Y].forEach((y) =>
      parts.push(bar(at(s * COLUMN_X, y, z0), at(s * COLUMN_X, y, z1), 0.26, 0.36, FRAME)),
    );
    railing(s * 5.25, UPPER, z0, z1, parts);
    railing(s * 3.45, LOWER, z0, z1, parts);
  });
}

function bridge(parts: BufferGeometry[]) {
  const z0 = -15.8;
  [-1, 1].forEach((s) => {
    const x = s * 2.8;
    [2.8, -1.3].forEach((y) =>
      parts.push(bar(at(x, y, z0), at(x, y, BRIDGE_END), 0.35, 0.45, FRAME)),
    );
    for (let z = z0; z > BRIDGE_END; z -= 4)
      parts.push(
        bar(at(x, -1.3, z), at(x, 2.8, z - 2), 0.2, 0.2, FRAME),
        bar(at(x, 2.8, z - 2), at(x, -1.3, z - 4), 0.2, 0.2, FRAME),
        bar(at(x, -1.3, z), at(s * 5.4, -1.3, z), 0.2, 0.25, FRAME),
        bar(at(0, 2.8, z), at(x, 2.8, z), 0.25, 0.3, FRAME),
      );
    railing(s * 5.3, BRIDGE_Y, z0 - 1, BRIDGE_END, parts);
    parts.push(bar(at(s * 0.85, -6.35, -13.6), at(s * 0.85, -6.35, -22.5), 0.2, 0.3, FRAME));
  });
  parts.push(
    bar(at(0, 2.3, -16.5), at(0, 2.3, -36), 0.3, 0.45, RAIL),
    box([1.1, 0.7, 1.6], [0, 1.75, -24], DARK),
    rod(at(0, 1.4, -24), at(0, -2.2, -24), 0.03, DARK, 4),
  );
  for (let z = -14; z > -22.5; z -= 0.8)
    parts.push(rod(at(-0.85, -6.18, z), at(0.85, -6.18, z), 0.07, DARK, 6));
}

function decks(): BufferGeometry {
  const slabs: BufferGeometry[] = [];
  const slab = (x0: number, x1: number, y: number, z0: number, z1: number) =>
    slabs.push(box([x1 - x0, 0.06, z0 - z1], [(x0 + x1) / 2, y - 0.03, (z0 + z1) / 2]));
  [-1, 1].forEach((s) => slab(s > 0 ? 2.6 : -5.4, s > 0 ? 5.4 : -2.6, BRIDGE_Y, -16.5, BRIDGE_END));
  for (let g = 0; g < BACKUP.gantries; g += 1) {
    const z0 = BRIDGE_END - g * BACKUP.gantryLength;
    const z1 = z0 - BACKUP.gantryLength;
    slab(-5.3, 5.3, UPPER, z0, z1);
    slab(-5.8, -3.4, LOWER, z0, z1);
    slab(3.4, 5.8, LOWER, z0, z1);
  }
  const geometry = merged(slabs);
  const position = geometry.getAttribute('position');
  const uv = Array.from(
    { length: position.count * 2 },
    (_, i) => (i % 2 ? position.getZ(i >> 1) : position.getX(i >> 1)) * 2.5,
  );
  return geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

function dashMaterial(map: Texture, color: ColorRepresentation): MeshBasicMaterial {
  return new MeshBasicMaterial({
    map,
    color,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
}

function dischargeMaterials(context: PartContext, map: Texture): Record<SoilId, MeshBasicMaterial> {
  const entries = SOIL_IDS.map((soil) => {
    const color = new Color(SOIL_COLORS[soil]).multiplyScalar(DISCHARGE_GAIN);
    return [soil, registered(context, 'slurryPipes', dashMaterial(map, color))] as const;
  });
  return Object.fromEntries(entries) as Record<SoilId, MeshBasicMaterial>;
}

function pipes(): BufferGeometry {
  return merged(
    PIPES.flatMap(([x, y], i) => {
      const tone = rgb(i ? '#6b6f63' : '#7c8a94');
      const parts = [
        rod(at(x, y, PIPE_FRONT), at(x, y, BACKUP.end - 2), PIPE_R, tone, 12),
        rod(at(x, y - PIPE_R, PIPE_FRONT), at(x, BRIDGE_Y - 0.3, PIPE_FRONT), PIPE_R, tone, 12),
      ];
      for (let z = PIPE_FRONT - 0.3; z > BACKUP.end; z -= 6)
        parts.push(rod(at(x, y, z), at(x, y, z - 0.12), PIPE_R + 0.06, tone, 10, true));
      return parts;
    }),
  );
}

export function buildBackup(context: PartContext) {
  const parts: BufferGeometry[] = [];
  bridge(parts);
  for (let g = 0; g < BACKUP.gantries; g += 1) {
    const z0 = BRIDGE_END - g * BACKUP.gantryLength;
    gantry(z0, z0 - BACKUP.gantryLength, parts);
    parts.push(...kit(g, z0).map(item));
  }
  const grating = context.tracker.track(gratingTexture());
  const dashMap = context.tracker.track(dashTexture());
  const feed = registered(context, 'slurryPipes', dashMaterial(dashMap, THEME.feedFlow));
  const discharge = dischargeMaterials(context, dashMap);
  const dashes = PIPES.map(([x, y], i) => {
    const tube = new CylinderGeometry(
      PIPE_R + 0.035,
      PIPE_R + 0.035,
      PIPE_FRONT - BACKUP.end,
      12,
      1,
      true,
    )
      .rotateX(Math.PI / 2)
      .translate(x, y, (PIPE_FRONT + BACKUP.end) / 2);
    const uv = tube.getAttribute('uv');
    const position = tube.getAttribute('position');
    for (let k = 0; k < uv.count; k += 1) uv.setY(k, ((i ? -1 : 1) * position.getZ(k)) / 3);
    return new Mesh(context.tracker.track(tube), i ? discharge.sand : feed);
  });
  const flow = namedGroup('flow', ...dashes);
  const lamps = Array.from({ length: 38 }, (_, i) =>
    lampBox((i % 2 ? 1 : -1) * COLUMN_X, 3.25, -18 - (i >> 1) * BACKUP.lampSpacing),
  );
  const root = namedGroup(
    'backup',
    meshOf(context, merged(parts), materialOf(context, 'gantries', PAINT)),
    meshOf(
      context,
      decks(),
      materialOf(context, 'gantries', { ...PAINT, roughness: 0.62, map: grating }),
    ),
    meshOf(context, pipes(), materialOf(context, 'slurryPipes', PAINT)),
    meshOf(context, merged(lamps), materialOf(context, UNDIMMED_GROUP, FINISH.lamp)),
    flow,
  );
  const gantries = anchorAt(root, -3.5, UPPER + 2.2, BRIDGE_END - 8);
  const pipeAnchor = anchorAt(root, PIPES[0][0], PIPES[0][1] + 0.3, -60);
  return {
    root,
    gantries,
    pipes: pipeAnchor,
    setFlow(visible: boolean, phase: number, soil: SoilId) {
      flow.visible = visible;
      dashMap.offset.y = -(phase * DASH_SPEED) % 1;
      dashes[1].material = discharge[soil];
    },
  };
}
