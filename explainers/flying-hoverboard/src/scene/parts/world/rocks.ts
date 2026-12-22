import { BufferAttribute, Color, IcosahedronGeometry, Vector3 } from 'three';
import type { BufferGeometry, InstancedMesh, Material } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { seededRandom } from '@core/random';
import type { ResourceTracker } from '@core/scene/resources';
import { WATER_Y } from '../../../model/layout';
import { LOOK, PALETTE } from './look';
import { fieldNoise } from './noise';
import { rockSpots } from './scatter';
import type { RockSpot } from './scatter';
import { instanced } from './trees';

const SHAPE = { detail: 1, lump: 0.3, scale: 1.3, flat: 0.45, seed: 29 } as const;
const UV_PER_TILE = 12;
const WET_LINE = 0.25;
const DEPTH = [0.85, 1.15] as const;
const TINTS = {
  dry: [new Color(PALETTE.limestone), new Color(PALETTE.talus), new Color(PALETTE.stain)],
  wet: new Color(PALETTE.wetRock),
};

function boulderGeometry(): BufferGeometry {
  const shell = new IcosahedronGeometry(1, SHAPE.detail);
  shell.deleteAttribute('uv');
  shell.deleteAttribute('normal');
  const geometry = mergeVertices(shell);
  shell.dispose();
  const position = geometry.getAttribute('position');
  const point = new Vector3();
  const count = position.count;
  const uvs = new Float32Array(count * 2);
  const surfaces = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3).fill(1);
  for (let index = 0; index < count; index += 1) {
    point.fromBufferAttribute(position, index);
    const bump = fieldNoise(
      point.x * SHAPE.scale + 3,
      point.y * SHAPE.scale + point.z,
      3,
      SHAPE.seed,
    );
    point.multiplyScalar(1 + (bump - 0.5) * 2 * SHAPE.lump);
    if (point.y < 0) point.y *= 1 - SHAPE.flat;
    position.setXYZ(index, point.x, point.y, point.z);
    uvs.set([(point.x + point.z) / UV_PER_TILE, point.y / UV_PER_TILE], index * 2);
    surfaces[index * 3] = 1;
  }
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setAttribute('surface', new BufferAttribute(surfaces, 3));
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function rockColour(rock: RockSpot): Color {
  const dry = TINTS.dry[Math.floor(rock.shade * TINTS.dry.length) % TINTS.dry.length];
  const wet = rock.y < WATER_Y + rock.size * rock.squash * WET_LINE;
  return dry
    .clone()
    .lerp(TINTS.wet, wet ? 0.6 : 0)
    .multiplyScalar(LOOK.albedo);
}

export function buildRocks(material: Material, tracker: ResourceTracker): InstancedMesh {
  const random = seededRandom(SHAPE.seed);
  const placements = rockSpots().map((rock) => ({
    position: new Vector3(rock.x, rock.y, rock.z),
    scale: new Vector3(
      rock.size,
      rock.size * rock.squash,
      rock.size * (DEPTH[0] + (DEPTH[1] - DEPTH[0]) * random()),
    ),
    turn: rock.turn,
    colour: rockColour(rock),
  }));
  const mesh = instanced(tracker.track(boulderGeometry()), material, placements);
  mesh.name = 'boulders';
  return tracker.track(mesh);
}
