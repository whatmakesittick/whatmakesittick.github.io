import { clamp, smoothstep } from '@core/math';
import type { Direction, Point } from '../ids';
import { EARTH_RADIUS_KM } from '../model/scale';
import { cross, dot, normalised, scaled, sum } from '../model/vectors';
import { AIR } from './shaders/air';

type Tone = Point;

const HALF_TURN = Math.PI / 2;
const MOST_DEPTH = 60;
const STEPS = 12;
const SPREAD_SHARE = 1 / (4 * Math.PI);

function slant(x: number, height: number, mu: number): number {
  const c = Math.sqrt(HALF_TURN * (x + height));
  if (mu >= 0) return (c / ((c - 1) * mu + 1)) * Math.exp(-height);
  const across = Math.sqrt(Math.max(0, 1 - mu * mu)) * (x + height);
  const deep = 2 * Math.sqrt(HALF_TURN * across) * Math.exp(Math.min(x - across, 40));
  return deep - (c / (1 - (c - 1) * mu)) * Math.exp(-height);
}

function depthToSun(h: number, mu: number): Tone {
  const { rayleighKm, mieKm, rayleigh, mie, mieLoss, ozone, ozoneKm, ozoneThick } = AIR;
  const thin = rayleighKm * slant(EARTH_RADIUS_KM / rayleighKm, h / rayleighKm, mu);
  const haze = mie * mieLoss * mieKm * slant(EARTH_RADIUS_KM / mieKm, h / mieKm, mu);
  const graze =
    ((EARTH_RADIUS_KM + h) * Math.sqrt(Math.max(0, 1 - mu * mu))) / (EARTH_RADIUS_KM + ozoneKm);
  const below = 1 - smoothstep(h, 10, 40);
  const layer =
    graze > 1.02
      ? 0
      : (ozoneThick / Math.sqrt(Math.max(1 - graze * graze, 0.012))) * (mu < 0 ? 2 - below : below);
  const at = (index: number) =>
    Math.min(MOST_DEPTH, rayleigh[index] * thin + ozone[index] * layer + haze);
  return [at(0), at(1), at(2)];
}

export function sunThrough(h: number, mu: number): Tone {
  const [r, g, b] = depthToSun(h, mu);
  return [Math.exp(-r), Math.exp(-g), Math.exp(-b)];
}

interface Path {
  readonly from: number;
  readonly to: number;
  readonly lands: boolean;
}

function pathOf(h: number, mu: number): Path | null {
  const r = EARTH_RADIUS_KM + h;
  const hits = (level: number) => {
    const c = (h - level) * (2 * EARTH_RADIUS_KM + h + level);
    const gap = (r * mu) ** 2 - c;
    if (gap < 0) return null;
    const q = Math.sqrt(gap);
    return [-r * mu - q, -r * mu + q] as const;
  };
  const top = hits(AIR.topKm);
  if (!top || top[1] <= 0) return null;
  const ground = hits(0);
  const lands = ground !== null && ground[0] > 0;
  return { from: Math.max(top[0], 0), to: lands ? ground[0] : top[1], lands };
}

export interface SkyLight {
  readonly glow: Tone;
  readonly lands: boolean;
}

export function skyGlow(h: number, up: Direction, sun: Direction, way: Direction): SkyLight {
  const mu = dot(way, up);
  const ahead = dot(way, sun);
  const path = pathOf(h, mu);
  if (!path) return { glow: [0, 0, 0], lands: false };
  const r = EARTH_RADIUS_KM + h;
  const lowest = clamp(-r * mu, path.from, path.to);
  const before = -Math.sqrt(lowest - path.from);
  const stride = (Math.sqrt(path.to - lowest) - before) / STEPS;
  const { rayleigh, mie, mieLoss, rayleighKm, mieKm, soft, softLoss, forward } = AIR;
  const phaseR = (3 / (16 * Math.PI)) * (1 + ahead * ahead);
  const g2 = forward * forward;
  const phaseM = Math.min(
    6,
    ((3 / (8 * Math.PI)) * (1 - g2) * (1 + ahead * ahead)) /
      ((2 + g2) * (1 + g2 - 2 * forward * ahead) ** 1.5),
  );
  const depth = [0, 0, 0];
  const glow = [0, 0, 0];
  for (let step = 0; step < STEPS; step += 1) {
    const x = before + (step + 0.5) * stride;
    const t = lowest + Math.sign(x) * x * x;
    const width = 2 * Math.abs(x) * stride;
    const high = Math.max(0, Math.sqrt(r * r + 2 * r * mu * t + t * t) - EARTH_RADIUS_KM);
    const thin = Math.exp(-high / rayleighKm) * width;
    const haze = Math.exp(-high / mieKm) * width;
    const sunUp = clamp((r * dot(sun, up) + t * ahead) / (EARTH_RADIUS_KM + high), -1, 1);
    const toSun = depthToSun(high, sunUp);
    for (let tone = 0; tone < glow.length; tone += 1) {
      const loss = rayleigh[tone] * thin + mie * mieLoss * haze;
      const seen = Math.exp(-(depth[tone] + loss / 2));
      depth[tone] += loss;
      const direct = Math.exp(-toSun[tone]);
      const spread = Math.exp(-toSun[tone] * softLoss) * soft * SPREAD_SHARE;
      glow[tone] +=
        seen *
        (rayleigh[tone] * thin * (direct * phaseR + spread) +
          mie * haze * (direct * phaseM + spread));
    }
  }
  return { glow: [glow[0], glow[1], glow[2]], lands: path.lands };
}

const LOW_RISE = 0.09;
const ABOVE: Tone = [0.1, 0.17, 0.3];

export interface Surroundings {
  readonly high: Tone;
  readonly low: Tone;
  readonly glowing: Tone;
  readonly below: Tone;
  readonly glowWay: Direction;
}

function groundTone(h: number, up: Direction, sun: Direction): Tone {
  const mu = dot(sun, up);
  const direct = sunThrough(0, mu);
  const { glow } = skyGlow(h, up, sun, scaled(up, -1));
  const albedo: Tone = [0.09, 0.1, 0.11];
  const day = smoothstep(mu, -0.12, 0.35);
  const span = (EARTH_RADIUS_KM / (EARTH_RADIUS_KM + h)) ** 2;
  const lit = (tone: number) =>
    span *
    (glow[tone] + (albedo[tone] / Math.PI) * (direct[tone] * Math.max(mu, 0) + ABOVE[tone] * day));
  return [lit(0), lit(1), lit(2)];
}

export function surroundingsOf(h: number, up: Direction, sun: Direction): Surroundings {
  const flat = sum(sun, scaled(up, -dot(sun, up)));
  const length = Math.hypot(...flat);
  const glowWay: Direction = length < 1e-3 ? [1, 0, 0] : scaled(flat, 1 / length);
  const side = normalised(cross(up, glowWay));
  const lifted = (way: Direction) => normalised(sum(way, scaled(up, LOW_RISE)));
  const seen = (way: Direction) => skyGlow(h, up, sun, way).glow;
  return {
    high: seen(normalised(sum(up, scaled(side, 0.3)))),
    low: seen(lifted(side)),
    glowing: seen(lifted(sum(scaled(glowWay, 0.8), scaled(side, 0.6)))),
    below: groundTone(h, up, sun),
    glowWay,
  };
}
