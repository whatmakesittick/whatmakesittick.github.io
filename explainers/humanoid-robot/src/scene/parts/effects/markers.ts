import {
  CircleGeometry,
  Group,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AssemblyState } from '../../../ids';
import { schemeColors } from '../../../theme';
import { materialOf, meshOf, owned } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import { OVERLAY, glowFinish, overlay, unitShaft } from './constants';
import type { Effect } from './constants';

const MARKER_ORDER = 21;
const DISC_SEGMENTS = 40;
const DISC_RING = [1.4, 1.62] as const;
const DISC_OPACITY = 0.95;
const DOT_SIDES = [20, 14] as const;
const DOT_RING = [2, 0.17, 6, 44] as const;
const PLUMB_SIDES = 6;
const PLUMB_OPACITY = 0.75;
const TICK_FROM = 0.5;
const TICK_SEGMENTS = 32;
const DISC_PER_M = 0.0105;
const DISC_MAX_M = 0.028;
const DOT_PER_M = 0.0062;
const DOT_MAX_M = 0.02;
const PLUMB_PER_M = 0.0009;
const TICK_PER_M = 0.0085;
const TICK_MAX_M = 0.022;
const LIFT_M = 0.002;
const FLAT = -Math.PI / 2;

export function balanceMarkers(
  context: PartContext,
): Effect & { readonly pressure: Object3D; readonly mass: Object3D } {
  const colors = schemeColors(context.scheme);
  const flat = (group: MaterialGroup, color: string) =>
    owned(context, group, new MeshBasicMaterial({ color, ...OVERLAY }));
  const marker = (geometry: BufferGeometry, material: Material) =>
    overlay(meshOf(context, geometry, material), MARKER_ORDER);
  const discMaterial = flat('pressurePoint', colors.centreOfPressure);
  const lineMaterial = flat('centreOfMass', colors.centreOfMass);
  const disc = marker(
    mergeGeometries([
      new CircleGeometry(1, DISC_SEGMENTS).rotateX(FLAT),
      new RingGeometry(...DISC_RING, DISC_SEGMENTS).rotateX(FLAT),
    ]),
    discMaterial,
  );
  const dot = marker(
    mergeGeometries([
      new SphereGeometry(1, ...DOT_SIDES),
      new TorusGeometry(...DOT_RING).rotateX(FLAT),
    ]),
    materialOf(context, 'centreOfMass', glowFinish(colors.centreOfMass, 0.6, 0.35)),
  );
  const plumb = marker(unitShaft(PLUMB_SIDES), lineMaterial);
  const tick = marker(new RingGeometry(TICK_FROM, 1, TICK_SEGMENTS).rotateX(FLAT), lineMaterial);
  const pressure = new Object3D();
  const mass = new Object3D();
  const group = new Group();
  disc.add(pressure);
  dot.add(mass);
  group.add(disc, dot, plumb, tick);
  let state: AssemblyState | null = null;
  return {
    object: group,
    pressure,
    mass,
    draw({ size, quiet }, next) {
      state = next ?? state;
      if (!state) return;
      const { cop, com } = state.reading.balance;
      const [x, height, z] = com;
      const dotRadius = Math.min(DOT_PER_M * size, DOT_MAX_M);
      const line = PLUMB_PER_M * size;
      disc.position.set(cop[0], LIFT_M, cop[2]);
      disc.scale.setScalar(Math.min(DISC_PER_M * size, DISC_MAX_M));
      dot.position.set(...com);
      dot.scale.setScalar(dotRadius);
      plumb.position.set(x, 0, z);
      plumb.scale.set(line, Math.max(height - dotRadius, 0), line);
      tick.position.set(x, LIFT_M, z);
      tick.scale.setScalar(Math.min(TICK_PER_M * size, TICK_MAX_M));
      discMaterial.opacity = DISC_OPACITY * quiet;
      lineMaterial.opacity = PLUMB_OPACITY * quiet;
    },
  };
}
