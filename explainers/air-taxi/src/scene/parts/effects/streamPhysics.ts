import { smoothstep } from '@core/math';
import { METRES_PER_SECOND_PER_KNOT } from '../../../model/scale';
import { SPIN_UP_RPM } from '../../../model/motion';
import { AIR } from './constants';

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
  const hover = AIR.hoverInducedMs * Math.sqrt(Math.max(thrust, 0)) * spin;
  const across = Math.hypot(perp[0], perp[1], perp[2]);
  const induced = Math.max(inducedVelocity(hover, Math.max(axialRaw, 0), across), MIN_FLOW_MS);
  target.induced = induced;
  target.axial = Math.max(axialRaw, AIR.minAxialShare * induced, MIN_FLOW_MS);
  target.strength = smoothstep(rpm, FADE_RPM.from, FADE_RPM.to);
  return target;
}

export function discThrust(share: number, thrustAlongAxis: number): number {
  return STATIONS * share * thrustAlongAxis;
}

export function streamTimeScale(speed: number): number {
  return AIR.visualScale * Math.sqrt(AIR.calmSpeedMs / Math.max(AIR.calmSpeedMs, speed));
}

export function streamReach(drop: number, calm: number): number {
  const near = 1 - smoothstep(drop, AIR.columnM / 2, AIR.columnM);
  return (AIR.columnM + (drop + AIR.spreadM - AIR.columnM) * near) * (1 - AIR.calmCut * calm);
}
