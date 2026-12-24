import { Group } from 'three';
import type { MeshStandardMaterialParameters } from 'three';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import type { FinishKind } from '../finishes';
import { finishMaterial } from '../finishes';
import { Bin } from '../geometry/bin';
import type { PartContext, SceneGroup } from './context';
import { meshOfBin } from './fittings';
import type { Part } from './fittings';
import { mapBins } from './moduleKit';
import type { BinName, Kit, KitBuilder } from './moduleKit';
import { buildArmAtRest, buildArmCarriage } from './arm';
import { hullCellBacks, hullCells, quiltParameters } from './moduleSkins';
import { RUSSIAN_MODULES } from './russianModules';
import { SHIP_BUILDERS } from './ships';
import { CUT_FLAG, NEAR_FLAG, SPILL_FLAG, spaceMaterial } from './space';
import { US_MODULES } from './usModules';

type ParameterSource = (context: PartContext) => MeshStandardMaterialParameters;

const FINISH_OF: Readonly<Record<BinName, FinishKind | ParameterSource>> = {
  plate: 'plate',
  metal: 'hardware',
  cloth: 'cloth',
  patch: quiltParameters,
  cells: (context) => ({ map: hullCells(context) }),
  cellBacks: (context) => ({ map: hullCellBacks(context) }),
  fine: 'hardware',
};
const SEED = 1998;

function* assemble(
  context: PartContext,
  name: string,
  sceneGroup: SceneGroup,
  parent: Group,
  builders: readonly KitBuilder[],
  flags: readonly string[] = [],
): Steps<Group> {
  const bins = mapBins(() => new Bin());
  const kit: Kit = { bins, random: seededRandom(SEED), rich: !context.software };
  for (const build of builders) {
    build(kit);
    yield;
  }
  const fine = new Group();
  for (const binName of Object.keys(FINISH_OF) as BinName[]) {
    const bin = bins[binName];
    if (bin.vertexCount === 0) continue;
    const finish = FINISH_OF[binName];
    const material =
      typeof finish === 'string'
        ? finishMaterial(context, sceneGroup, finish, undefined, flags)
        : spaceMaterial(context, sceneGroup, finish(context), flags);
    meshOfBin(context, bin, material, `${name}-${binName}`, binName === 'fine' ? fine : parent);
    yield;
  }
  parent.add(fine);
  return fine;
}

export interface ModulesPart extends Part {
  readonly armStandIn: Group;
}

export function* buildModules(context: PartContext): Steps<ModulesPart> {
  const group = new Group();
  const armStandIn = new Group();
  group.add(armStandIn);
  const fine = [
    yield* assemble(
      context,
      'modules',
      'modules',
      group,
      [...US_MODULES, ...RUSSIAN_MODULES],
      [CUT_FLAG, SPILL_FLAG, NEAR_FLAG],
    ),
    yield* assemble(context, 'ships', 'modules', group, SHIP_BUILDERS),
    yield* assemble(context, 'arm-base', 'arm', group, [buildArmCarriage]),
    yield* assemble(context, 'arm', 'arm', armStandIn, [buildArmAtRest]),
  ];
  return { group, fine, armStandIn };
}
