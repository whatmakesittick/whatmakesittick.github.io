import { Quaternion } from 'three';
import { clamp, easeInOutCubic, lerp } from '@core/math';
import type { RouteId } from '../ids';
import { earthTurn } from '../model/layout';
import { TIMES_S } from './constants';

export interface Motion {
  advance(deltaSeconds: number): boolean;
}

export function settled(
  value: number,
  target: number,
  deltaSeconds: number,
  seconds: number,
  within: number,
): number {
  const next = lerp(target, value, Math.exp(-deltaSeconds / seconds));
  return Math.abs(next - target) < within ? target : next;
}

export class Level implements Motion {
  value: number;
  target: number;
  private readonly seconds: number;

  constructor(value = 0, seconds: number = TIMES_S.fade) {
    this.value = value;
    this.target = value;
    this.seconds = seconds;
  }

  jump(value: number): void {
    this.value = value;
    this.target = value;
  }

  advance(deltaSeconds: number): boolean {
    const step = deltaSeconds / this.seconds;
    this.value += clamp(this.target - this.value, -step, step);
    return this.value !== this.target;
  }
}

export class DrawnSky implements Motion {
  seconds: number;
  private target: number;
  private from = 0;
  private passed = Infinity;

  constructor(seconds: number) {
    this.seconds = seconds;
    this.target = seconds;
  }

  jump(seconds: number): void {
    this.seconds = seconds;
    this.target = seconds;
    this.passed = Infinity;
  }

  aim(seconds: number): void {
    this.target = seconds;
    if (this.isGliding || Math.abs(seconds - this.seconds) <= TIMES_S.skyJump) return;
    this.from = this.seconds;
    this.passed = 0;
  }

  get links(): number {
    if (!this.isGliding) return 1;
    const { linksFade, skyGlides } = TIMES_S;
    const leaving = 1 - this.passed / linksFade;
    const returning = (this.passed - linksFade - skyGlides) / linksFade;
    return clamp(Math.max(leaving, returning), 0, 1);
  }

  advance(deltaSeconds: number): boolean {
    if (!this.isGliding) {
      this.seconds = settled(this.seconds, this.target, deltaSeconds, TIMES_S.skySettles, 0.01);
      return this.seconds !== this.target;
    }
    this.passed += deltaSeconds;
    const share = clamp((this.passed - TIMES_S.linksFade) / TIMES_S.skyGlides, 0, 1);
    this.seconds = lerp(this.from, this.target, easeInOutCubic(share));
    return true;
  }

  private get isGliding(): boolean {
    return this.passed < 2 * TIMES_S.linksFade + TIMES_S.skyGlides;
  }
}

export class RouteTurn implements Motion {
  readonly ground = new Quaternion();
  route: RouteId;
  share = 1;
  private target: RouteId;
  private readonly from = new Quaternion();
  private readonly to = new Quaternion();
  private passed = Infinity;

  constructor(route: RouteId) {
    this.route = route;
    this.target = route;
    this.jump(route);
  }

  jump(route: RouteId): void {
    this.route = route;
    this.target = route;
    this.share = 1;
    this.passed = Infinity;
    this.ground.set(...earthTurn(route));
    this.to.copy(this.ground);
  }

  aim(route: RouteId): void {
    if (route === this.target) return;
    this.target = route;
    this.from.copy(this.ground);
    this.to.set(...earthTurn(route));
    this.passed = 0;
  }

  get trip(): number {
    const { tripHides, earthTurns } = TIMES_S;
    if (this.passed === Infinity) return 1;
    const leaving = 1 - this.passed / tripHides;
    const returning = (this.passed - tripHides - earthTurns) / tripHides;
    return clamp(Math.max(leaving, returning), 0, 1);
  }

  advance(deltaSeconds: number): boolean {
    if (this.passed === Infinity) return false;
    this.passed += deltaSeconds;
    const { tripHides, earthTurns } = TIMES_S;
    if (this.passed >= tripHides) this.route = this.target;
    this.share = easeInOutCubic(clamp((this.passed - tripHides) / earthTurns, 0, 1));
    this.ground.slerpQuaternions(this.from, this.to, this.share);
    if (this.passed >= 2 * tripHides + earthTurns) this.passed = Infinity;
    return true;
  }
}
