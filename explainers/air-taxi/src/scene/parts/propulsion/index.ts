import { Group, Matrix4, Mesh, Object3D, Vector3 } from 'three';
import type { Material, ShaderMaterial } from 'three';
import { toRadians } from '@core/math';
import { registered } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import type { FlightReading, PartId, Point, Side, StationId, ViewOptions } from '../../../ids';
import { STATION_IDS } from '../../../ids';
import { BATTERY_PACKS, STATIONS, TAIL_POD, TIP_POD, wingChordY } from '../../../model/layout';
import { PROPELLER_RADIUS_M } from '../../../model/scale';
import type { LinkagePose } from '../../../model/linkage';
import { DRIVE_ARM, linkagePose } from '../../../model/linkage';
import { SUN_POSITIONS, sunDirection } from '../../../theme';
import type { PartContext } from '../context';
import type { DiscFrame, PropulsionPart } from '../types';
import { bladeGeometry } from './blade';
import { BladeSet, fadeBlades } from './blades';
import { cableMaterial } from './cableMaterial';
import { ARM, DISC_TONE, MOTOR, RENDER_ORDER, TAIL_SHAPE, TIP_SHAPE } from './constants';
import { nacelleRadius } from './profiles';
import { discGeometry, discMaterial } from './disc';
import { createFinishes } from './finishes';
import type { InboardRig } from './inboard';
import { buildInboard, inboardKit, poseInboard } from './inboard';
import type { PodRig } from './pods';
import { buildWholePod, wholePodKit } from './pods';
import { buildPacks, buildPowerLines, sideSlot } from './power';
import type { DiscLook } from './spin';
import { discLook, phaseFromClock, spinAt, spinTable } from './spin';
import type { SpinInput } from './spinState';
import { SpinState } from './spinState';

interface Station {
  readonly id: StationId;
  readonly hand: Side;
  readonly slot: number;
  readonly rig: PodRig;
  readonly inboard: InboardRig | null;
  readonly disc: ShaderMaterial;
  readonly spin: SpinState;
  readonly frame: MutableFrame;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

interface MutableFrame {
  station: StationId;
  centre: [number, number, number];
  axis: [number, number, number];
  rpm: number;
  share: number;
  stopped: boolean;
}

const POSE_STEPS_PER_DEGREE = 20;
const STATION_PHASE = 0.37;
const LABEL = {
  gap: 0.06,
  packZ: 1.4,
  packLift: 0.14,
  nacelleAt: 0,
  motorAt: -0.12,
  propellerShare: 0.78,
  propellerLift: 0.05,
} as const;

function anchorAt(parent: Object3D, [x, y, z]: Point): Object3D {
  const anchor = new Object3D();
  anchor.position.set(x, y, z);
  anchor.updateMatrix();
  parent.add(anchor);
  return anchor;
}

function labelAnchors(group: Group, byId: (id: StationId) => Station): Map<PartId, Object3D> {
  const tip = byId(4).rig;
  const inboard = byId(3);
  const outerArm = inboard.inboard?.drive[1] ?? inboard.rig.root;
  return new Map<PartId, Object3D>([
    ['wingtipPod', anchorAt(tip.root, [TIP_SHAPE.widestAt, 0, TIP_POD.radius + LABEL.gap])],
    [
      'inboardPod',
      anchorAt(inboard.rig.root, [LABEL.nacelleAt, 0, nacelleRadius(LABEL.nacelleAt) + LABEL.gap]),
    ],
    ['tailPod', anchorAt(byId(6).rig.root, [TAIL_SHAPE.widestAt, 0, TAIL_POD.radius + LABEL.gap])],
    ['linkage', anchorAt(outerArm, [DRIVE_ARM.length / 2, 0, ARM.driveThickness + LABEL.gap])],
    [
      'propeller',
      anchorAt(tip.hub, [LABEL.propellerLift, 0, PROPELLER_RADIUS_M * LABEL.propellerShare]),
    ],
    ['motor', anchorAt(inboard.rig.hub, [LABEL.motorAt, 0, MOTOR.ringRadius + LABEL.gap])],
    [
      'battery',
      anchorAt(group, [
        BATTERY_PACKS[0].from[0],
        wingChordY(LABEL.packZ) + LABEL.packLift,
        LABEL.packZ,
      ]),
    ],
  ]);
}

export function* buildPropulsion(context: PartContext): Steps<PropulsionPart> {
  const finishes = createFinishes(context);
  const { colors } = finishes;
  const sun = new Vector3(...sunDirection(SUN_POSITIONS[context.scheme]));
  const table = yield* spinTable();
  const group = new Group();
  const tipKit = yield* wholePodKit('tip');
  const tailKit = yield* wholePodKit('tail');
  const linkageKit = yield* inboardKit(
    { face: colors.linkageDrive, edge: '#8d939b' },
    { face: colors.linkageFollower, edge: '#7b818a' },
  );
  const discShape = context.tracker.track(discGeometry());
  const bladeMaterial = fadeBlades(finishes.blades);
  const handSlots: Record<Side, number> = { [-1]: 0, 1: 0 };
  const stations: Station[] = STATION_IDS.map((id) => {
    const { kind, turn } = STATIONS[id];
    const hand = -turn as Side;
    const material = registered(
      context,
      'propeller',
      discMaterial(
        {
          dark: colors.blade,
          sheen: DISC_TONE[context.scheme].sheen,
          tip: colors.bladeTip,
          sun: colors.sun,
          lift: DISC_TONE[context.scheme].lift,
          ring: DISC_TONE[context.scheme].ring,
        },
        sun,
      ),
    );
    material.uniforms.uSigma.value = hand;
    const disc = new Mesh(discShape, material);
    disc.renderOrder = RENDER_ORDER.discs;
    const inboard =
      kind === 'inboard' ? buildInboard(context, finishes, linkageKit, id, disc) : null;
    const rig =
      inboard ??
      buildWholePod(
        context,
        finishes,
        kind === 'tip' ? tipKit : tailKit,
        id,
        kind === 'tip' ? 'tip' : 'tail',
        disc,
      );
    group.add(rig.root);
    const slot = handSlots[hand];
    handSlots[hand] += 1;
    return {
      id,
      hand,
      slot,
      rig,
      inboard,
      disc: material,
      spin: new SpinState(hand),
      frame: { station: id, centre: [0, 0, 0], axis: [1, 0, 0], rpm: 0, share: 0, stopped: false },
    };
  });
  yield;
  const bladeSet = (hand: Side) =>
    new BladeSet(
      context,
      bladeGeometry(hand, colors.blade, colors.bladeTip),
      bladeMaterial,
      handSlots[hand],
    );
  const blades: Record<Side, BladeSet> = { 1: bladeSet(1), [-1]: bladeSet(-1) };
  group.add(blades[1].mesh, blades[-1].mesh);
  yield;
  const cables = registered(context, 'battery', cableMaterial(colors.cable));
  const lines = buildPowerLines(context, cables);
  const packs = buildPacks(context, finishes, cables);
  lines.fixed.visible = false;
  group.add(lines.fixed, packs);
  stations.forEach(({ id, rig }) => {
    const pod = lines.pods.get(id);
    if (!pod) return;
    rig.cables.add(pod);
    rig.cables.visible = false;
  });
  yield;

  const byId = (id: StationId) => stations[id - 1];
  const rightLinkage = anchorAt(byId(3).rig.root, [0, 0, 0]);
  const rightTipPod = byId(4).rig.hub;
  const labels = labelAnchors(group, byId);

  const poses = new Map<number, LinkagePose>();
  const poseAt = (tilt: number): LinkagePose => {
    const key = Math.round(tilt * POSE_STEPS_PER_DEGREE);
    let pose = poses.get(key);
    if (!pose) {
      pose = linkagePose(key / POSE_STEPS_PER_DEGREE);
      poses.set(key, pose);
    }
    return pose;
  };
  const rotor = new Matrix4();
  const relative = (object: Object3D): Matrix4 => {
    rotor.copy(object.matrix);
    for (let node = object.parent; node && node !== group; node = node.parent)
      rotor.premultiply(node.matrix);
    return rotor;
  };
  let cutaway: boolean | null = null;
  const showCutaway = (on: boolean) => {
    cutaway = on;
    stations.forEach(({ rig }) => {
      rig.skins.forEach(({ mesh, base, hide }) => {
        mesh.visible = !(on && hide);
        mesh.material = on && !hide ? finishes.glass : (base as Material);
        mesh.renderOrder = on && !hide ? RENDER_ORDER.glass : 0;
      });
      rig.internals.forEach((part) => (part.visible = on));
      rig.cables.visible = on;
    });
    lines.fixed.visible = on;
    packs.visible = on;
  };
  const power = cables.uniforms.uPower.value as number[];
  const look = discLook(0);
  const frames: readonly DiscFrame[] = stations.map((station) => station.frame);
  const input: Mutable<SpinInput> = {
    pure: 0,
    stopped: false,
    rpm: 0,
    runningRpm: 0,
    pitch: 0,
    runningPitch: 0,
    deltaSeconds: 0,
  };
  stations.forEach(({ rig }) => rig.hub.updateMatrix());

  const placeStation = (station: Station, flight: FlightReading, look: DiscLook) => {
    const { rig, inboard, spin, frame } = station;
    const tilt = toRadians(flight.podTilt[station.id - 1]);
    if (inboard) {
      poseInboard(inboard, poseAt(flight.podTilt[station.id - 1]), tilt);
      inboard.unit.updateMatrix();
      inboard.drive.forEach((arm) => arm.updateMatrix());
      inboard.follower.updateMatrix();
    } else {
      rig.root.rotation.z = tilt;
    }
    rig.root.updateMatrix();
    const matrix = relative(rig.hub);
    frame.centre[0] = matrix.elements[12];
    frame.centre[1] = matrix.elements[13];
    frame.centre[2] = matrix.elements[14];
    frame.axis[0] = Math.cos(tilt);
    frame.axis[1] = Math.sin(tilt);
    const pitch = toRadians(spin.pitch);
    blades[station.hand].place(station.slot, matrix, spin.angle, pitch, station.hand, look.blades);
    const uniforms = station.disc.uniforms;
    uniforms.uBlur.value = look.blur;
    uniforms.uSmear.value = look.smear;
    uniforms.uSmearLength.value = look.smearLength;
    uniforms.uBlade.value = spin.angle;
    uniforms.uPitch.value = pitch;
  };

  return {
    group,
    labels,
    rightLinkage,
    rightTipPod,
    update(flight: FlightReading, view: ViewOptions, deltaSeconds: number) {
      const phase = phaseFromClock(flight.clock);
      const pure = spinAt(table, phase);
      let runningRpm = 0;
      let runningPitch = flight.bladePitch[0];
      STATION_IDS.forEach((_, i) => {
        if (flight.stopped[i]) return;
        runningRpm = Math.max(runningRpm, flight.rpm[i]);
        runningPitch = flight.bladePitch[i];
      });
      const thrust = flight.forces.propTotal;
      power.fill(0);
      let moving = false;
      stations.forEach((station, i) => {
        input.pure = pure + i * STATION_PHASE;
        input.stopped = flight.stopped[i];
        input.rpm = flight.rpm[i];
        input.runningRpm = runningRpm;
        input.pitch = flight.bladePitch[i];
        input.runningPitch = runningPitch;
        input.deltaSeconds = deltaSeconds;
        moving = station.spin.advance(input) || moving;
        placeStation(station, flight, discLook(station.spin.rpm, look));
        const share = runningRpm > 0 ? station.spin.rpm / runningRpm : 0;
        power[i] = thrust * share * share;
        const slot = sideSlot(STATIONS[station.id].side);
        power[slot] += power[i] / 3;
        station.frame.rpm = flight.rpm[i];
        station.frame.share = flight.shares[i];
        station.frame.stopped = flight.stopped[i];
      });
      cables.uniforms.uPhase.value = phase;
      if (cutaway !== view.cutaway) showCutaway(view.cutaway);
      return moving;
    },
    discFrames: () => frames,
    dispose() {
      blades[1].mesh.dispose();
      blades[-1].mesh.dispose();
      poses.clear();
      group.removeFromParent();
    },
  };
}
