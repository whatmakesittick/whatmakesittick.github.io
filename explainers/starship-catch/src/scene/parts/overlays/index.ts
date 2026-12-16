import type { Steps } from '@core/scene/pacing';
import type { PartId } from '../../../ids';
import { namedGroup } from '../context';
import type { PartContext, SceneUnit } from '../context';
import { ForceArrows } from './forces';
import { buildPath } from './path';

export function* buildOverlays(context: PartContext): Steps<SceneUnit> {
  const forces = new ForceArrows(context);
  const path = yield* buildPath(context);
  return {
    root: namedGroup('overlays', forces.root, path.root),
    anchors: new Map<PartId, typeof forces.anchor>([
      ['forceArrows', forces.anchor],
      ['path', path.anchor],
    ]),
    setState: (state) => {
      forces.setState(state);
      path.setState(state);
    },
    update: (_deltaSeconds, view) => forces.update(view.camera),
  };
}
