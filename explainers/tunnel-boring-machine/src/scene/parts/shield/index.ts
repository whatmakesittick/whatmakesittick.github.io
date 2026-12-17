import type { Steps } from '@core/scene/pacing';
import type { AssemblyState } from '../../../ids';
import { namedGroup } from '../context';
import type { PartContext, SceneUnit } from '../context';

export function* buildShield(context: PartContext): Steps<SceneUnit> {
  yield;
  const root = namedGroup('shield');
  context.invalidate();
  return {
    root,
    anchors: new Map(),
    setState(state: AssemblyState) {
      root.userData.phase = state.phase;
    },
  };
}
