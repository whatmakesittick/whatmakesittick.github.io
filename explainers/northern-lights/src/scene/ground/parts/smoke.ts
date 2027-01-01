import { BufferAttribute, BufferGeometry, Points } from 'three';
import type { Vector3 } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { LAYERS, SMOKE } from '../constants';
import { SMOKE_FRAGMENT, SMOKE_VERTEX } from '../shaders/smoke';
import { shaded } from './context';
import type { GroundContext } from './context';

export function buildSmoke(context: GroundContext, pipe: Vector3): Points {
  const { tracker, uniforms } = context;
  uniforms.uPipe.value.copy(pipe);
  const geometry = tracker.track(new BufferGeometry());
  const puffs = Float32Array.from({ length: SMOKE.puffs }, (_, index) => index / SMOKE.puffs);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(SMOKE.puffs * 3), 3));
  geometry.setAttribute('aPuff', new BufferAttribute(puffs, 1));
  const material = shaded(context, UNDIMMED_GROUP, {
    vertexShader: SMOKE_VERTEX,
    fragmentShader: SMOKE_FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  const points = new Points(geometry, material);
  points.name = 'smoke';
  points.frustumCulled = false;
  points.renderOrder = LAYERS.haze;
  return points;
}
