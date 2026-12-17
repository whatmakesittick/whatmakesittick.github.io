import { smoothstep } from '@core/math';
import { METRES_PER_SECOND_PER_KNOT } from '../../../model/scale';
import { SPIN_UP_RPM } from '../../../model/motion';
import { STREAM } from './constants';

const STATIONS = 6;
const INDUCED_ROUNDS = 6;
const FADE_RPM = { from: 40, to: 360 } as const;
const MIN_FLOW_MS = 0.05;

export interface DiscFlow {
  axial: number;
  induced: number;
  readonly perp: [number, number, number];
  strength: number;
}

export function emptyFlow(): DiscFlow {
  return { axial: 0, induced: 0, perp: [0, 0, 0], strength: 0 };
}

export function freeStreamMs(knots: number): number {
  return Math.max(knots, 0) * METRES_PER_SECOND_PER_KNOT;
}

export function inducedVelocity(
  hoverInduced: number,
  axial: number,
  perpendicular: number,
): number {
  let induced = hoverInduced;
  for (let round = 0; round < INDUCED_ROUNDS; round += 1) {
    const through = Math.hypot(perpendicular, axial + induced);
    induced = through > 1e-6 ? (hoverInduced * hoverInduced) / through : hoverInduced;
  }
  return induced;
}

export function discFlow(
  axis: readonly [number, number, number],
  speed: number,
  thrust: number,
  rpm: number,
  target: DiscFlow = emptyFlow(),
): DiscFlow {
  const [nx, ny, nz] = axis;
  const axialRaw = speed * nx;
  const { perp } = target;
  perp[0] = -speed + speed * nx * nx;
  perp[1] = speed * nx * ny;
  perp[2] = speed * nx * nz;
  const spin = Math.min(1, rpm / SPIN_UP_RPM);
  const hover = STREAM.hoverInducedMs * Math.sqrt(Math.max(thrust, 0)) * spin;
  const across = Math.hypot(perp[0], perp[1], perp[2]);
  const induced = Math.max(inducedVelocity(hover, Math.max(axialRaw, 0), across), MIN_FLOW_MS);
  target.induced = induced;
  target.axial = Math.max(axialRaw, STREAM.minAxialShare * induced, MIN_FLOW_MS);
  target.strength = smoothstep(rpm, FADE_RPM.from, FADE_RPM.to);
  return target;
}

export function discThrust(share: number, thrustAlongAxis: number): number {
  return STATIONS * share * thrustAlongAxis;
}

export function streamTimeScale(speed: number): number {
  return STREAM.visualScale * Math.sqrt(STREAM.calmSpeedMs / Math.max(STREAM.calmSpeedMs, speed));
}

export function flowTime(a: number, radius: number, axial: number, induced: number): number {
  const x = a / radius;
  const c = axial + 2 * induced;
  const rise = Math.log((c * Math.exp(2 * x) + axial) / (c + axial)) / (2 * c);
  const fall = Math.log((c + axial * Math.exp(-2 * x)) / (c + axial)) / (2 * axial);
  return radius * (rise - fall);
}

export function contraction(a: number, radius: number, axial: number, induced: number): number {
  return Math.sqrt((axial + induced) / (axial + induced * (1 + Math.tanh(a / radius))));
}
