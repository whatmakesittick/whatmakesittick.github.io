import { Group, Object3D, Vector3 } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { PartContext } from '../context';
import type { BuildEffects, EffectsPart, FixedLabelId } from '../types';
import { sameScale, viewScale } from './constants';
import { forceArrows } from './forces';
import { balanceMarkers, pinMarkers } from './markers';
import { pressureMap } from './pressureMap';

const START_DISTANCE_M = 4.5;
const LABEL_TOWARD_CAMERA_M = 0.35;
const toCamera = new Vector3();

function facingAnchor(mark: Object3D, parent: Object3D): Object3D {
  const anchor = new Object3D();
  parent.add(anchor);
  (mark.parent ?? mark).onBeforeRender = (_renderer, _scene, camera) => {
    const at = mark.getWorldPosition(anchor.position);
    toCamera.setFromMatrixPosition(camera.matrixWorld).sub(at);
    at.add(toCamera.setLength(LABEL_TOWARD_CAMERA_M));
    anchor.updateMatrixWorld();
  };
  return anchor;
}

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
      ['centreOfMass', facingAnchor(markers.mass, markers.object)],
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
