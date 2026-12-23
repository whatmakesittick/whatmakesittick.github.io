import { Group, Object3D, TorusGeometry } from 'three';
import type { BufferGeometry, Material, Mesh } from 'three';
import { meshOf } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import type { PodKind, StationId } from '../../../ids';
import type { PodSpec } from '../../../model/layout';
import { TAIL_POD, TIP_POD, hingeOf } from '../../../model/layout';
import { SPINNER_RADIUS_M } from '../../../model/scale';
import type { PartContext } from '../context';
import { ROTOR, TAIL_SHAPE, TIP_SHAPE } from './constants';
import type { Finishes } from './finishes';
import { internalSet, internalsGroup } from './internals';
import type { InternalSet } from './internals';
import type { PodShape, ProfileSample } from './profiles';
import { bodyFront, podProfile } from './profiles';
import { lathe, merge } from './shapes';

export interface Skin {
  readonly mesh: Mesh;
  readonly base: Material;
  readonly hide: boolean;
}

export function skinOf(mesh: Mesh, hide = false): Skin {
  return { mesh, base: mesh.material as Material, hide };
}

export interface PodRig {
  readonly station: StationId;
  readonly root: Group;
  readonly hub: Object3D;
  readonly skins: Skin[];
  readonly internals: Group[];
  readonly cables: Group;
}

export interface WholePodKit {
  readonly spec: PodSpec;
  readonly skin: BufferGeometry;
  readonly ring: BufferGeometry;
  readonly lip: BufferGeometry;
  readonly spinner: BufferGeometry;
  readonly internals: InternalSet;
}

const PROFILE_STEPS = 30;
const EDGE = 0.004;
const LIP_TUBE = 0.006;

export function hubBand(axial: number, radius: number): BufferGeometry {
  return new TorusGeometry(radius, LIP_TUBE, 6, ROTOR.lathe)
    .rotateY(Math.PI / 2)
    .translate(axial, 0, 0);
}

export function spinnerGeometry(nose: number, radius = SPINNER_RADIUS_M): BufferGeometry {
  const back = ROTOR.hubBack;
  const samples: ProfileSample[] = [
    [-back, 0.06],
    [-back, radius - EDGE],
    [-back + EDGE, radius],
  ];
  for (let i = 0; i <= ROTOR.spinnerSteps; i += 1) {
    const share = i / ROTOR.spinnerSteps;
    const axial = -ROTOR.spinnerBack + share * (nose + ROTOR.spinnerBack);
    samples.push([axial, radius * Math.pow(1 - share * share, ROTOR.spinnerPower)]);
  }
  return lathe(samples, ROTOR.lathe);
}

export function ringProfile(
  front: number,
  back: number,
  radius: number,
  inner = SPINNER_RADIUS_M,
): ProfileSample[] {
  return [
    [back, radius * 0.6],
    [back, radius - EDGE],
    [back + EDGE, radius],
    [front - EDGE * 2, radius * 0.985],
    [front - EDGE, inner + EDGE * 2],
    [front, inner],
  ];
}

function podShape(kind: PodKind): PodShape {
  return kind === 'tip' ? TIP_SHAPE : TAIL_SHAPE;
}

export function* wholePodKit(kind: PodKind): Steps<WholePodKit> {
  const spec = kind === 'tip' ? TIP_POD : TAIL_POD;
  const shape = podShape(kind);
  const front = bodyFront(spec, shape);
  const body = podProfile(spec, shape, PROFILE_STEPS);
  const skin = lathe(
    [...body, [front, shape.ringRadius + EDGE * 3], [front - EDGE, shape.ringRadius + EDGE]],
    ROTOR.lathe + 8,
  );
  yield;
  const ring = lathe(
    ringProfile(spec.arm - ROTOR.hubBack, front - EDGE * 4, shape.ringRadius, shape.spinnerRadius),
    ROTOR.lathe,
  );
  const lip = merge([
    hubBand(front + EDGE, shape.ringRadius + EDGE),
    hubBand(spec.arm - ROTOR.hubBack, shape.spinnerRadius),
  ]);
  const spinner = spinnerGeometry(spec.noseAhead + ROTOR.noseStretch, shape.spinnerRadius);
  yield;
  return { spec, skin, ring, lip, spinner, internals: internalSet(spec.radius) };
}

export function buildWholePod(
  context: PartContext,
  finishes: Finishes,
  kit: WholePodKit,
  station: StationId,
  kind: 'tip' | 'tail',
  disc: Mesh,
): PodRig {
  const root = new Group();
  root.position.set(...hingeOf(station));
  const hub = new Object3D();
  hub.position.set(kit.spec.arm, 0, 0);
  const skin = meshOf(context, kit.skin, finishes.paint(kind));
  const ring = meshOf(context, kit.ring, finishes.get('ring'));
  const lip = meshOf(context, kit.lip, finishes.get('lip'));
  const spinner = meshOf(context, kit.spinner, finishes.get('spinner'));
  const internals = internalsGroup(context, finishes, kit.internals, ['motor', 'dark', 'cooler']);
  internals.position.copy(hub.position);
  spinner.position.copy(hub.position);
  disc.position.copy(hub.position);
  const cables = new Group();
  root.add(skin, ring, lip, spinner, internals, disc, hub, cables);
  return {
    station,
    root,
    hub,
    skins: [skinOf(skin), skinOf(ring)],
    internals: [internals],
    cables,
  };
}
