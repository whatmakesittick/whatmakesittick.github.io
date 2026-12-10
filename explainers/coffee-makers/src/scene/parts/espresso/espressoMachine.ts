import type { Steps } from '@core/scene/pacing';
import type { MachineBuild, PartContext } from '../context';
import { buildStubMachine } from '../stubMachine';

export function buildEspresso(context: PartContext): Steps<MachineBuild> {
  return buildStubMachine(context, 'espresso');
}
