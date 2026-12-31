import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Vector3 } from 'three';
import type { Mesh } from 'three';
import { SKY } from '../../../theme';
import { FIELD_LINES, LAYERS } from '../constants';
import { LINE_FRAGMENT, LINE_VERTEX, lineDefines } from '../shaders/lines';
import { drawn, shaded } from './context';
import type { GroundContext } from './context';

const CORNERS = new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]);
const FACES = [0, 1, 2, 2, 1, 3];

export type FarPlace = (alongKm: number, heightKm: number, into: Vector3) => Vector3;

export interface FieldLines {
  readonly mesh: Mesh;
  lay(place: FarPlace): void;
}

export function buildLines(context: GroundContext): FieldLines {
  const { count, apartKm, lowKm, highKm } = FIELD_LINES;
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(CORNERS, 3));
  geometry.setIndex(FACES);
  const ends = [
    { name: 'aFoot', heightKm: lowKm },
    { name: 'aTop', heightKm: highKm },
  ].map(({ name, heightKm }) => {
    const places = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    geometry.setAttribute(name, places);
    return { places, heightKm };
  });
  geometry.instanceCount = count;
  const material = shaded(context, 'fieldLine', {
    vertexShader: LINE_VERTEX,
    fragmentShader: LINE_FRAGMENT,
    defines: lineDefines(SKY.fieldLine),
    transparent: true,
    depthWrite: false,
  });
  const at = new Vector3();
  return {
    mesh: drawn(context, 'lines', geometry, material, LAYERS.lines),
    lay(place) {
      ends.forEach(({ places, heightKm }) => {
        for (let line = 0; line < count; line += 1) {
          const { x, y, z } = place((line - (count - 1) / 2) * apartKm, heightKm, at);
          places.setXYZ(line, x, y, z);
        }
        places.needsUpdate = true;
      });
    },
  };
}
