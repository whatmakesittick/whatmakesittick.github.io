import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import type { Section } from '../context';
import { label } from '../context';
import type { PartContext } from '../context';
import { LID, LYRE } from '../../../model';
import { CloseLook } from '../closeLook';
import { buildLegs } from './legs';
import { buildLid, lidPoint } from './lid';
import { buildLyre } from './lyre';
import { buildShell } from './shell';
import { CaseXray } from './xray';

const CASE_LABEL = { reach: 1, z: -1.4, clearance: 0.01 } as const;
const CASE_LABEL_POINT = lidPoint(
  CASE_LABEL.reach,
  CASE_LABEL.z,
  LID.thickness + CASE_LABEL.clearance,
);

export function* createCase(context: PartContext): Steps<Section> {
  const root = namedGroup('case');
  const lyre = buildLyre(context);
  const shell = buildShell(context);
  yield;
  root.add(shell, buildLid(context), ...buildLegs(context), lyre.root);
  label(context, 'case', root, CASE_LABEL_POINT);
  label(context, 'pedals', lyre.root, [0, LYRE.pedalY, LYRE.z + LYRE.pedalLength]);
  const look = new CloseLook();
  const xray = new CaseXray(context.cut, look.amount);
  xray.watch(root);
  return {
    root,
    setState: (state) => {
      xray.setState(state);
      lyre.setState(state);
    },
    animate: (frame) => {
      const looking = look.step(frame.delta);
      return lyre.animate(frame.delta) || looking;
    },
    focus: (view) => look.focus(view),
  };
}
