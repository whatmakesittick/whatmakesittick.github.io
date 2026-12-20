import { Group } from 'three';
import type { Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { PartContext } from '../context';
import type { BuildEffects, EffectsPart, FixedLabelId } from '../types';
import { sameScale, viewScale } from './constants';
import { ForceArrows } from './forces';
import { BalanceMarkers } from './markers';
import { PressureMap } from './pressureMap';

const START_DISTANCE_M = 4.5;

function* effects(context: PartContext): Steps<EffectsPart> {
  const group = new Group();
  const map = new PressureMap(context);
  const markers = new BalanceMarkers(context);
  yield;
  const forces = new ForceArrows(context);
  group.add(map.mesh, markers.group, forces.group);
  let view = viewScale(START_DISTANCE_M);
  let measured = false;
  map.fade(view);
  const labels = new Map<FixedLabelId, Object3D>([
    ['pressurePoint', markers.pressureAnchor],
    ['centreOfMass', markers.massAnchor],
    ['groundForce', forces.anchor],
  ]);
  return {
    group,
    labels,
    setState(state) {
      map.setState(state);
      markers.setState(state, view);
      forces.setState(state, view.size);
    },
    update(_deltaSeconds, cameraDistance) {
      const next = viewScale(cameraDistance);
      if (measured && sameScale(next, view)) return false;
      const moved = measured;
      measured = true;
      view = next;
      map.fade(view);
      markers.layout(view);
      forces.layout(view.size);
      return moved;
    },
    dispose: () => undefined,
  };
}

export const buildEffects: BuildEffects = effects;
