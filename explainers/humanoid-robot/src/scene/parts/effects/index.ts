import { Group } from 'three';
import type { Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { PartContext } from '../context';
import type { BuildEffects, EffectsPart, FixedLabelId } from '../types';
import { sameScale, viewScale } from './constants';
import { forceArrows } from './forces';
import { balanceMarkers, pinMarkers } from './markers';
import { pressureMap } from './pressureMap';

const START_DISTANCE_M = 4.5;

function* effects(context: PartContext): Steps<EffectsPart> {
  const map = pressureMap(context);
  const markers = balanceMarkers(context);
  yield;
  const forces = forceArrows(context);
  const parts = [map, markers, forces, pinMarkers(context)];
  const group = new Group();
  group.add(...parts.map(({ object }) => object));
  let view = viewScale(START_DISTANCE_M);
  let measured = false;
  map.draw(view);
  return {
    group,
    labels: new Map<FixedLabelId, Object3D>([
      ['pressurePoint', markers.pressure],
      ['centreOfMass', markers.mass],
      ['groundForce', forces.anchor],
    ]),
    setState: (state) => {
      map.object.visible = markers.object.visible = state.view.forces && !state.section;
      parts.forEach((part) => part.draw(view, state));
    },
    update(_deltaSeconds, cameraDistance) {
      const next = viewScale(cameraDistance);
      if (measured && sameScale(next, view)) return false;
      const moved = measured;
      measured = true;
      view = next;
      parts.forEach((part) => part.draw(view));
      return moved;
    },
    dispose: () => undefined,
  };
}

export const buildEffects: BuildEffects = effects;
