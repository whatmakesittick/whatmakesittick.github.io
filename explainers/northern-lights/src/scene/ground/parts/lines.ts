import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments } from 'three';
import type { Vector3 } from 'three';
import { registered } from '@core/scene/meshes';
import { SKY } from '../../../theme';
import { LAYERS } from '../constants';
import type { GroundContext } from './context';

const RAYS = { count: 25, apartKm: 22, lowKm: 100, highKm: 420 } as const;
const STRENGTH = 0.34;
const ENDS = [RAYS.lowKm, RAYS.highKm] as const;

export type FarPlace = (eastKm: number, northKm: number, heightKm: number) => Vector3;

export interface FieldLines {
  readonly object: LineSegments;
  lay(northKm: number, far: FarPlace): void;
  show(share: number): void;
}

export function buildLines(context: Pick<GroundContext, 'materials' | 'tracker'>): FieldLines {
  const geometry = context.tracker.track(new BufferGeometry());
  const places = new BufferAttribute(new Float32Array(RAYS.count * ENDS.length * 3), 3);
  geometry.setAttribute('position', places);
  const material = registered(
    context,
    'fieldLine',
    new LineBasicMaterial({
      color: SKY.fieldLine,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const object = new LineSegments(geometry, material);
  object.name = 'lines';
  object.frustumCulled = false;
  object.renderOrder = LAYERS.lines;
  return {
    object,
    lay(northKm, far) {
      for (let ray = 0; ray < RAYS.count; ray += 1) {
        const eastKm = (ray - (RAYS.count - 1) / 2) * RAYS.apartKm;
        ENDS.forEach((heightKm, end) => {
          const { x, y, z } = far(eastKm, northKm, heightKm);
          places.setXYZ(ray * ENDS.length + end, x, y, z);
        });
      }
      places.needsUpdate = true;
    },
    show(share) {
      material.opacity = STRENGTH * share;
      object.visible = share > 0;
    },
  };
}
