import type { Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId } from '../../../ids';
import { materialOf, namedGroup } from '../context';
import type { PartContext, SceneUnit } from '../context';
import { buildSlurry } from './chambers';
import { SHIELD_FINISH } from './finishes';
import { mudded } from './mud';
import type { MudUniforms } from './mud';
import { buildShell } from './shell';
import { buildCutterhead } from './tools';

export function* buildShield(context: PartContext): Steps<SceneUnit> {
  const mud: MudUniforms = { uMud: { value: 0.35 }, uFlow: { value: 0 }, uDay: { value: 0 } };
  yield;
  const head = yield* buildCutterhead(context, mud);
  yield;
  const skin = mudded(
    materialOf(context, 'shield', SHIELD_FINISH.skin),
    mud,
    SHIELD_FINISH.skin.color,
    'skin',
  );
  const shell = yield* buildShell(context, skin);
  yield;
  const slurry = buildSlurry(context, mud);
  const root = namedGroup('shield', head.root, shell.root, slurry.root);
  const anchors = new Map<PartId, Object3D>([
    ['cutterhead', head.anchors.cutterhead],
    ['cutters', head.anchors.cutters],
    ['slurryChamber', slurry.anchors.slurryChamber],
    ['airCushion', slurry.anchors.airCushion],
    ['mainDrive', shell.anchors.mainDrive],
    ['shield', shell.anchors.shield],
  ]);
  context.invalidate();
  return {
    root,
    anchors,
    setState(state: AssemblyState) {
      head.spin.rotation.z = state.run.headAngle;
      mud.uMud.value = state.run.mud;
      head.setMud(state.run.mud);
      mud.uDay.value = state.run.daylight;
      shell.removed.visible = state.cut === 'none';
      slurry.setState(state);
    },
    dispose() {
      slurry.dispose();
    },
  };
}
