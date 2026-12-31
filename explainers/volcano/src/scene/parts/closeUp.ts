import { CircleGeometry, Group, Mesh } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../ids';
import { PIPE_CLOSE_UP } from '../../model';
import { LAYERS } from '../constants';
import type { PipeAnchor } from '../pose';
import { CLOSE_UP_FRAGMENT, CLOSE_UP_VERTEX } from '../shaders/closeUpShader';
import { named, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';

const SIDES = 96;

export interface CloseUp extends SceneUnit {
  readonly root: Group;
}

export function buildCloseUp(context: PartContext, pipe: PipeAnchor): CloseUp {
  const { tracker } = context;
  const { offset, radius } = PIPE_CLOSE_UP;
  const root = new Group();
  const uShare = { value: 0 };
  const uTorn = { value: 0 };
  const uDepthM = { value: 0 };
  const geometry = tracker.track(new CircleGeometry(1, SIDES));
  const pane = unpicked(
    new Mesh(
      geometry,
      shaded(
        context,
        UNDIMMED_GROUP,
        { uShare, uTorn, uDepthM },
        {
          vertexShader: CLOSE_UP_VERTEX,
          fragmentShader: CLOSE_UP_FRAGMENT,
          transparent: true,
          depthTest: false,
        },
      ),
    ),
  );
  pane.name = 'closeUp';
  pane.renderOrder = LAYERS.marks;
  pane.position.set(...offset);
  pane.scale.setScalar(radius);
  root.add(pane);
  pipe.object.add(root);
  named(context, 'closeUp', root, offset);
  return {
    root,
    setState({ froth }: AssemblyState) {
      root.visible = froth !== null;
      if (!froth) return;
      pipe.goTo(froth.depthM);
      uShare.value = froth.share;
      uTorn.value = froth.torn ? 1 : 0;
      uDepthM.value = froth.depthM;
    },
    update: (deltaSeconds) => pipe.update(deltaSeconds),
  };
}
