import { Mesh, PlaneGeometry } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { RUSH_FRAGMENT, RUSH_VERTEX } from '../shaders/rushShader';
import { shaded, unpicked } from './context';
import type { PartContext } from './context';

const WIDE = 2.1;

export interface RushMoment {
  readonly travel: number;
  readonly ahead: number;
  readonly share: number;
  readonly torn: number;
}

export interface Rush {
  readonly mesh: Mesh;
  show(moment: RushMoment | null): void;
}

export function buildRush(context: PartContext): Rush {
  const uniforms = {
    uWide: { value: WIDE },
    uTravel: { value: 0 },
    uAhead: { value: 0 },
    uShare: { value: 0 },
    uTorn: { value: 0 },
  };
  const mesh = unpicked(
    new Mesh(
      context.tracker.track(new PlaneGeometry(2, 2)),
      shaded(context, UNDIMMED_GROUP, uniforms, {
        vertexShader: RUSH_VERTEX,
        fragmentShader: RUSH_FRAGMENT,
      }),
    ),
  );
  mesh.name = 'rush';
  mesh.renderOrder = -1;
  mesh.visible = false;
  return {
    mesh,
    show(moment) {
      mesh.visible = moment !== null;
      if (!moment) return;
      uniforms.uTravel.value = moment.travel;
      uniforms.uAhead.value = moment.ahead;
      uniforms.uShare.value = moment.share;
      uniforms.uTorn.value = moment.torn;
    },
  };
}
