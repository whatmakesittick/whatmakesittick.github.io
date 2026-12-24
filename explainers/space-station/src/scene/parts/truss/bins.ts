import type { Random } from '@core/random';
import type { ScenePoint } from '../../../model/frame';
import { Bin } from '../../geometry/bin';
import type { Look } from '../../geometry/bin';
import { between } from '../fittings';

export interface Bins {
  readonly metal: Bin;
  readonly cloth: Bin;
  readonly fine: Bin;
  readonly rich: boolean;
}

export function bins(rich: boolean): Bins {
  return { metal: new Bin(), cloth: new Bin(), fine: new Bin(), rich };
}

const CLOTH_UV = [0.45, 0.45] as const;
const SEEDS = 1000;

export function wrapped(
  { cloth, rich }: Bins,
  random: Random,
  look: Look,
  centre: ScenePoint,
  size: ScenePoint,
  soft = 0.07,
): void {
  const options = {
    shade: between(random, 0.78, 1.02),
    uv: CLOTH_UV,
    uvOffset: [random(), random()] as const,
  };
  const seed = random() * SEEDS;
  if (rich) cloth.bundle(look, centre, size, seed, options);
  else cloth.box(look, centre, size, { ...options, soft });
}
