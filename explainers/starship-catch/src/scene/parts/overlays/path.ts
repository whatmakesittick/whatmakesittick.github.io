import { BufferGeometry, Float32BufferAttribute, Object3D, Points, PointsMaterial } from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { clamp, lerp } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { VEHICLE_IDS } from '../../../ids';
import type { AssemblyState, MomentId, Point, VehicleId } from '../../../ids';
import { MOMENTS, RUN_STARTS, VEHICLE_HEIGHT, runAt } from '../../../model';
import { THEME } from '../../../theme';
import { vehicleAxisPoint } from '../../pose';
import { namedGroup, owned } from '../context';
import type { PartContext } from '../context';

const STEP_S = 0.1;
const STEPS_PER_YIELD = 150;
const XYZ = 3;
const HALF = 0.5;
const MIN_SPEED = 4;
const LINE = { pixels: 2.5, dash: 8, gap: 5, opacity: 0.95, ahead: 0.35, reach: 600 } as const;
const TICK_PIXELS = 9;

const RUN_ENDS: Readonly<Record<VehicleId, number>> = {
  booster: MOMENTS.caught,
  ship: MOMENTS.shipCaught,
};

const TICKS: Readonly<Record<VehicleId, readonly MomentId[]>> = {
  booster: ['relight', 'fiveEngines', 'threeEngines', 'armsClose'],
  ship: ['flipStart', 'upright', 'twoEngines'],
};

const DASH_TEST =
  'if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX';
const DEPTH_DASH = `float period = exp2(floor(log2(max(1.0 / (gl_FragCoord.w * reach), 1.0))));
if (mod(vLineDistance / period, dashSize + gapSize) > dashSize) discard;`;
const OUTPUT = 'gl_FragColor = vec4( diffuseColor.rgb, alpha );';
const SPLIT_OUTPUT = `alpha *= vLineDistance > split ? ahead : 1.0;\n${OUTPUT}`;

interface Track {
  readonly id: VehicleId;
  readonly root: Object3D;
  readonly positions: readonly number[];
  readonly arcs: readonly number[];
}

function centreAt(phase: number): Point {
  const { vehicle } = runAt(phase);
  return vehicleAxisPoint(vehicle, VEHICLE_HEIGHT[vehicle.id] * HALF);
}

function pathMaterial(context: PartContext): LineMaterial {
  const material = new LineMaterial({
    color: THEME.path,
    linewidth: LINE.pixels,
    dashed: true,
    dashSize: LINE.dash,
    gapSize: LINE.gap,
    opacity: LINE.opacity,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  material.uniforms.split = { value: 0 };
  material.uniforms.ahead = { value: LINE.ahead };
  material.uniforms.reach = { value: LINE.reach };
  material.fragmentShader = `uniform float split;\nuniform float ahead;\nuniform float reach;\n${material.fragmentShader
    .replace(DASH_TEST, DEPTH_DASH)
    .replace(OUTPUT, SPLIT_OUTPUT)}`;
  return owned(context, 'path', material);
}

function tickMaterial(context: PartContext): PointsMaterial {
  return owned(
    context,
    'path',
    new PointsMaterial({
      color: THEME.path,
      map: context.textures.dot,
      size: TICK_PIXELS,
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
}

function* sampleTrack(id: VehicleId): Steps<number[]> {
  const positions: number[] = [];
  const count = Math.round((RUN_ENDS[id] - RUN_STARTS[id]) / STEP_S);
  for (let step = 0; step <= count; step += 1) {
    if (step % STEPS_PER_YIELD === 0) yield;
    positions.push(...centreAt(RUN_STARTS[id] + step * STEP_S));
  }
  return positions;
}

function arcLengths(positions: readonly number[]): number[] {
  const arcs = [0];
  for (let index = XYZ; index < positions.length; index += XYZ) {
    const step = Math.hypot(
      positions[index] - positions[index - XYZ],
      positions[index + 1] - positions[index + 1 - XYZ],
      positions[index + 2] - positions[index + 2 - XYZ],
    );
    arcs.push(arcs[arcs.length - 1] + step);
  }
  return arcs;
}

function ticks(context: PartContext, id: VehicleId, material: PointsMaterial): Points {
  const geometry = context.tracker.track(new BufferGeometry());
  const positions = TICKS[id].flatMap((moment) => centreAt(MOMENTS[moment]));
  geometry.setAttribute('position', new Float32BufferAttribute(positions, XYZ));
  return new Points(geometry, material);
}

function interpolate(values: readonly number[], at: number, stride: number, offset = 0): number {
  const index = Math.min(Math.floor(at), values.length / stride - 2);
  return lerp(values[index * stride + offset], values[(index + 1) * stride + offset], at - index);
}

export class TrackPath {
  readonly root = namedGroup('path');
  readonly anchor = new Object3D();
  private readonly material: LineMaterial;
  private readonly tracks: Track[] = [];

  constructor(context: PartContext) {
    this.material = pathMaterial(context);
    this.root.add(this.anchor);
  }

  *build(context: PartContext): Steps<this> {
    const dots = tickMaterial(context);
    for (const id of VEHICLE_IDS) {
      const positions = yield* sampleTrack(id);
      const geometry = context.tracker.track(new LineGeometry()).setPositions(positions);
      const line = new Line2(geometry, this.material).computeLineDistances();
      const root = namedGroup(`${id}Path`, line, ticks(context, id, dots));
      this.root.add(root);
      this.tracks.push({ id, root, positions, arcs: arcLengths(positions) });
    }
    return this;
  }

  setState({ phase, run, view }: AssemblyState): void {
    const { vehicle } = run;
    this.root.visible = view.path && vehicle.visible;
    this.tracks.forEach((track) => (track.root.visible = track.id === vehicle.id));
    const track = this.tracks.find(({ id }) => id === vehicle.id);
    if (!this.root.visible || !track) return;
    const last = track.arcs.length - 1;
    const at = clamp((phase - RUN_STARTS[track.id]) / STEP_S, 0, last);
    this.material.uniforms.split.value = interpolate(track.arcs, at, 1);
    const lag = VEHICLE_HEIGHT[vehicle.id] / Math.max(vehicle.speed, MIN_SPEED) / STEP_S;
    const label = at - lag >= 0 ? at - lag : Math.min(at + lag, last);
    const coordinate = (axis: number) => interpolate(track.positions, label, XYZ, axis);
    this.anchor.position.set(coordinate(0), coordinate(1), coordinate(2));
  }
}

export function buildPath(context: PartContext): Steps<TrackPath> {
  return new TrackPath(context).build(context);
}
