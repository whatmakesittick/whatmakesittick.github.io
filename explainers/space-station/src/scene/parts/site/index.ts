import { Group } from 'three';
import type { Matrix4 } from 'three';
import type { AssemblyState, RunReading } from '../../../ids';
import type { Steps } from '@core/scene/pacing';
import { SCHEME_COLORS } from '../../../theme';
import type { CurveLine } from '../../geometry/repair/rig';
import type { PartContext } from '../context';
import type { DetailBuilder, DetailPart } from '../detail';
import { flowMeshes, flowUniforms } from '../inside/flowMaterial';
import { createStationArm } from '../repair/arm';
import { createBayFrame } from '../repair/bay/bay';
import { createFlakes } from '../repair/bay/flakes';
import { createBayLines } from '../repair/bay/lines';
import { HOSE_FREE, mouthOf } from '../repair/bay/places';
import { rootFlow } from '../repair/bay/roots';
import { createRepairKit } from '../repair/looks';
import { createPumpModules } from '../repair/pump';
import { pumpFlow } from '../repair/pump/plumbing';
import { createSpacewalker } from '../repair/suit';
import { armGoalAt, reachFor } from './armReach';
import { armWalkerAt } from './armWalker';
import { createFarSite } from './far';
import { createSiteLight, heatShare, tankFill } from './light';
import { jumperBoxAt, lineEndAt, plugAt } from './lines';
import { oldModuleAt, spareModuleAt } from './modules';
import type { Moment } from './moment';
import { BAY_IN_SCENE, PARKED_OLD, SCENE_IN_BAY, STOWED_SPARE } from './place';
import { placeSiteAnchors } from './siteLabels';
import { tetheredWalkerAt } from './tetheredWalker';
import { hipToHandrail, hipToFootPlate } from './tethers';
import { BETWEEN_WALKS, WHEN } from './when';

const LINES = [0, 1, 2, 3] as const;
const PLUGS = [0, 1, 2, 3, 4] as const;
const FLAKE_LINE = 2;
const FLAKE_SECONDS = 2.2;
const OPEN_SECONDS = 0.8;
const BOX_SEEN = 0.02;
const WHEEL_TURN = 1.7;
const OUTSIDE = 0.5;
const FAR = { from: 45, back: 40 } as const;
const WARM_UP_FRAMES = 2;

function placed(group: Group, frame: Matrix4): void {
  group.matrixAutoUpdate = false;
  group.matrix.copy(frame);
  group.matrixWorldNeedsUpdate = true;
}

export const buildSite: DetailBuilder = function* (
  context: PartContext,
  state: AssemblyState,
): Steps<DetailPart> {
  const kit = yield* createRepairKit(context);
  const root = new Group();
  root.name = 'work-site';
  placed(root, BAY_IN_SCENE);

  const frame = yield* createBayFrame(kit, { group: 'truss' }, [PARKED_OLD, STOWED_SPARE]);
  yield;
  const { old, spare, works } = yield* createPumpModules(kit, 'pumpModule', 'sparePump');
  yield;
  const lineHeat = { value: 1 };
  const lines = yield* createBayLines(kit, { group: 'fluidLines', glow: lineHeat });
  yield;
  const flowing = flowUniforms();
  const { warm, cold } = SCHEME_COLORS.dark;
  const stream = flowMeshes(context, 'fluidLines', { cold, warm }, flowing, pumpFlow(), false);
  const roots = flowMeshes(context, 'fluidLines', { cold, warm }, flowing, rootFlow(), false);
  const flakes = createFlakes(kit, { group: 'fluidLines' }, mouthOf(HOSE_FREE[FLAKE_LINE]));
  const fade = { value: 1 };
  const rider = yield* createSpacewalker(
    kit,
    { group: 'walkers', fade },
    { stripes: true, footPlate: true },
  );
  yield;
  const helper = yield* createSpacewalker(
    kit,
    { group: 'walkers', fade },
    { stripes: false, footPlate: false },
  );
  yield;
  const arm = yield* createStationArm(kit, { group: 'arm' });
  yield;
  const far = createFarSite(kit);
  yield;
  const near = new Group();
  near.add(
    frame,
    old.group,
    spare.group,
    lines.group,
    stream,
    roots,
    flakes.mesh,
    rider.group,
    helper.group,
    arm.group,
  );
  far.group.visible = false;
  root.add(near, far.group);
  const marks = placeSiteAnchors(root);
  const light = createSiteLight(context.space);

  let isStreamDrawn = true;
  let open = 0;
  let framesShown = 0;
  let goal = 0;
  let isRepairHidden = false;
  let isOutside = false;
  let isTethered = false;
  let tethers: readonly CurveLine[] = [];
  let seated = { old: true, spare: false };

  const showLines = ({ repair }: Moment) => {
    LINES.forEach((line) => {
      const { at, leverTurn, capShare } = lineEndAt(repair, line);
      lines.setHose(line, at, leverTurn, capShare);
    });
    PLUGS.forEach((plug) => lines.setPlug(plug, plugAt(repair, plug)));
    lines.setJumperBox(
      jumperBoxAt(repair),
      repair.jumperBox > BOX_SEEN || repair.walkers > 0 ? 1 : 0,
    );
  };

  const showWalkers = ({ phase, repair }: Moment, orbit: RunReading['orbit']) => {
    const moment = { phase, repair };
    const first = armWalkerAt(moment);
    const second = tetheredWalkerAt(moment);
    fade.value = repair.walkers;
    const reach = reachFor(armGoalAt(phase, first.frame, first.plateYaw));
    arm.setJoints(reach);
    const isWorking = repair.walkers > OUTSIDE;
    far.show({
      old: old.group.matrix,
      spare: spare.group.matrix,
      arm: reach,
      rider: isWorking ? first.frame : undefined,
      helper: isWorking ? second.frame : undefined,
    });
    light.update(orbit, [first, second], repair.walkers);
    tethers = [hipToHandrail(second, phase), hipToFootPlate(first, phase)];
    isTethered = isWorking;
    if (repair.walkers <= 0) return;
    rider.setPose(first.pose, first.driverPlace, first.driverTurn);
    placed(rider.group, first.frame);
    helper.setPose(second.pose);
    placed(helper.group, second.frame);
  };

  const showWorks = ({ phase, loops, orbit }: RunReading, isDrawn: boolean) => {
    const { travel, flow } = loops.port;
    works.setWorks(-travel * WHEEL_TURN, tankFill(orbit.angle));
    flowing.uTravel.value = travel;
    flowing.uFlow.value = flow;
    isStreamDrawn = isDrawn;
    roots.visible = isDrawn;
    placed(stream, phase > BETWEEN_WALKS ? spare.group.matrix : old.group.matrix);
  };

  const showStream = () => {
    const isInPlace = seated.old || seated.spare;
    stream.visible = isStreamDrawn && open > 0 && (isInPlace || !isRepairHidden);
  };

  const showRepair = () => {
    rider.group.visible = helper.group.visible = isOutside && !isRepairHidden;
    arm.group.visible = !isRepairHidden;
    old.group.visible = seated.old || !isRepairHidden;
    spare.group.visible = seated.spare || !isRepairHidden;
    tethers.forEach((line, i) => lines.setTether(i, line, isTethered && !isRepairHidden));
    showStream();
  };

  const showOpening = () => {
    old.setOpen(open);
    spare.setOpen(open);
    showStream();
  };

  const showHeat = ({ phase, wings }: RunReading) => {
    const heat = heatShare(wings.port.glow);
    const isNew = phase > BETWEEN_WALKS;
    lineHeat.value = heat;
    old.glow.value = isNew ? heatShare(0) : heat;
    spare.glow.value = isNew ? heat : heatShare(0);
  };

  const setState = ({ run, view }: AssemblyState) => {
    const { phase, repair } = run;
    const moment: Moment = { phase, repair };
    const oldFrame = oldModuleAt(repair);
    const spareFrame = spareModuleAt(repair);
    placed(old.group, oldFrame);
    placed(spare.group, spareFrame);
    [oldFrame, spareFrame].forEach((frameOf, i) =>
      kit.visor.uSceneToModules.value[i].copy(frameOf).invert().multiply(SCENE_IN_BAY),
    );
    showLines(moment);
    showWalkers(moment, run.orbit);
    showHeat(run);
    showWorks(run, view.coolant);
    showOpening();
    isOutside = repair.walkers > 0;
    seated = { old: repair.oldSlide === 0, spare: repair.spareSlide === 1 };
    showRepair();
    flakes.setFlakes(repair.flakes, (phase - WHEN.flakesFrom) * FLAKE_SECONDS);
    marks.update(moment, { old: oldFrame, spare: spareFrame });
    goal = view.walls ? 0 : 1;
  };
  setState(state);
  open = goal;
  showOpening();

  return {
    root,
    labels: marks.labels,
    setState,
    update(deltaSeconds, { metresToTarget, hidesRepair }) {
      framesShown += 1;
      const isWarming = framesShown <= WARM_UP_FRAMES;
      const isFar = !isWarming && metresToTarget > (near.visible ? FAR.from : FAR.back);
      const isHidden = hidesRepair && !isWarming;
      const hasChanged = isFar === near.visible || isHidden !== isRepairHidden;
      if (hasChanged) {
        near.visible = !isFar;
        far.group.visible = isFar;
        isRepairHidden = isHidden;
        showRepair();
        context.refreshShadows();
      }
      if (open === goal) return isWarming || hasChanged;
      const step = deltaSeconds / OPEN_SECONDS;
      open = goal > open ? Math.min(goal, open + step) : Math.max(goal, open - step);
      showOpening();
      context.refreshShadows();
      return true;
    },
    dispose: () => flakes.mesh.dispose(),
  };
};
