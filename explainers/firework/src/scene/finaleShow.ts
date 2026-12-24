import { Group, Vector3 } from 'three';
import { smoothstep } from '@core/math';
import type { PackingId } from '../ids';
import { finaleShells, flashStrength, withFewerShells } from '../model/finale';
import type { FinaleShell } from '../model/finale';
import { heightAt } from '../model/flight';
import { starList } from '../model/packing';
import { burstMiddle, burstWidth } from '../model/reading';
import {
  CLIMB_EMBERS,
  EMBER_TONE,
  FLASH_ON_FAR_SKY,
  FLASH_TONE,
  LEAST_GLOW_RADIUS_M,
  burstLight,
  crowdShare,
} from './burstLight';
import { buildBurst } from './parts/burst';
import type { Burst, ShapesOf } from './parts/burst';
import { buildClimber } from './parts/climber';
import type { Climber } from './parts/climber';
import type { PartContext } from './parts/context';
import type { Flash } from './parts/flash';
import { MOST_LIGHTS } from './parts/night';
import type { Night, SkyLight } from './parts/night';
import type { PictureFrame } from './parts/picture';
import { buildRaft } from './parts/shoreline';
import { buildSmoke } from './parts/smoke';
import type { Smoke } from './parts/smoke';

export interface FinaleSky {
  readonly night: Night;
  readonly frame: PictureFrame;
  readonly flash: Flash;
  readonly shapesOf: ShapesOf;
}

export interface FinaleShow {
  readonly root: Group;
  set(clock: number, last: PackingId, flash: number): void;
}

interface Actor {
  readonly burst: Burst;
  readonly smoke: Smoke;
  readonly climber: Climber;
  readonly haze: Vector3;
}

const FRAME = { middle: [0, 175, 0], reach: 265, tight: 0.3, detail: 2 } as const;
const GONE_AFTER_S = 4.4;
const SMOKE_S = { thick: 0.25, thins: 2.4, gone: 5.5 } as const;
const HAZE_REACH_M = 110;
const MOST_GLOW = 2.4;

function stage(context: PartContext, shapesOf: ShapesOf): Actor {
  const haze = new Vector3();
  return {
    burst: buildBurst(context, shapesOf),
    smoke: buildSmoke(context, haze),
    climber: buildClimber(context),
    haze,
  };
}

function burstingLight(shell: FinaleShell, age: number, flash: number): SkyLight {
  const { packing, climb, x, z, height } = shell;
  const conditions = { shellSpeed: climb, air: 'on' } as const;
  return {
    glow: burstLight(starList(packing), age).tone.addScaledVector(
      FLASH_TONE,
      flash * FLASH_ON_FAR_SKY,
    ),
    place: new Vector3(x, height + burstMiddle(packing, age, conditions), z),
    radius: Math.max(burstWidth(packing, age, conditions) / 2, LEAST_GLOW_RADIUS_M),
  };
}

function climbingLight({ x, z }: FinaleShell, clock: number): SkyLight {
  return {
    glow: EMBER_TONE.clone().multiplyScalar(CLIMB_EMBERS),
    place: new Vector3(x, heightAt(clock), z),
    radius: LEAST_GLOW_RADIUS_M,
  };
}

export function strongest(lights: SkyLight[]): SkyLight[] {
  const chosen = lights.sort((a, b) => b.glow.lengthSq() - a.glow.lengthSq()).slice(0, MOST_LIGHTS);
  const whole = chosen.reduce((sum, { glow }) => sum + glow.length(), 0);
  const share = Math.min(MOST_GLOW / Math.max(whole, Number.EPSILON), 1);
  chosen.forEach(({ glow }) => glow.multiplyScalar(share));
  return chosen;
}

function lightHaze(haze: Vector3, shell: FinaleShell, lights: readonly SkyLight[]): void {
  haze.setScalar(0);
  lights.forEach(({ glow, place }) => {
    const away = Math.hypot(place.x - shell.x, place.y - shell.height, place.z - shell.z);
    haze.addScaledVector(glow, Math.exp(-((away / HAZE_REACH_M) ** 2)));
  });
}

export function buildFinaleShow(context: PartContext, sky: FinaleSky): FinaleShow {
  const { night, frame, flash, shapesOf } = sky;
  const chosen = (last: PackingId) =>
    context.software ? withFewerShells(finaleShells(last)) : finaleShells(last);
  const root = new Group();
  const lit = new Group();
  const actors = new Map<number, Actor>();
  const raft = buildRaft(context);
  chosen('ball').forEach(({ x, z }) => {
    const moored = raft.clone();
    moored.position.set(x, 0, z);
    root.add(moored);
  });
  root.add(lit);

  const bringIn = (shell: FinaleShell, index: number): Actor => {
    const known = actors.get(index);
    if (known) return known;
    const actor = stage(context, shapesOf);
    const { burst, smoke, climber } = actor;
    climber.points.position.set(shell.x, 0, shell.z);
    [burst.root, burst.bright, smoke.root].forEach((object) =>
      object.position.set(shell.x, shell.height, shell.z),
    );
    root.add(smoke.root, burst.root, climber.points);
    lit.add(burst.bright);
    actors.set(index, actor);
    return actor;
  };

  const showShell = (shell: FinaleShell, { burst, smoke, climber }: Actor, clock: number) => {
    const { packing, climb, turn, burstAt, fuse } = shell;
    const age = clock - burstAt;
    const climbing = clock - burstAt + fuse;
    burst.setPacking(packing);
    burst.set({
      age: age >= 0 && age < GONE_AFTER_S ? age : null,
      phase: clock,
      climb,
      air: 'on',
      turn,
      close: false,
      compared: false,
    });
    const thickness =
      smoothstep(age, 0, SMOKE_S.thick) * (1 - smoothstep(age, SMOKE_S.thins, SMOKE_S.gone));
    smoke.set(thickness > 0 ? age : null, crowdShare(starList(packing).length) * thickness);
    climber.set(climbing > 0 && age < 0 ? climbing : null);
  };

  const lightOf = (shell: FinaleShell, clock: number, strength: number): SkyLight[] => {
    const age = clock - shell.burstAt;
    if (age >= GONE_AFTER_S || age < -shell.fuse) return [];
    if (age < 0) return [climbingLight(shell, age + shell.fuse)];
    return [burstingLight(shell, age, flashStrength(shell, clock) > 0 ? strength : 0)];
  };

  return {
    root,
    set(clock, last, strength) {
      const shells = chosen(last);
      const lights = strongest(shells.flatMap((shell) => lightOf(shell, clock, strength)));
      night.give(lights);
      shells.forEach((shell, index) => {
        const waiting = clock < shell.burstAt - shell.fuse;
        if (waiting && !actors.has(index)) return;
        const actor = bringIn(shell, index);
        showShell(shell, actor, clock);
        lightHaze(actor.haze, shell, lights);
      });
      const flashing = shells.find((shell) => flashStrength(shell, clock) > 0);
      if (flashing) flash.root.position.set(flashing.x, flashing.height, flashing.z);
      flash.set(flashing && !context.software ? strength : 0, false);
      night.uTime.value = clock;
      frame.uMiddle.value.set(...FRAME.middle);
      frame.uReach.value = FRAME.reach;
      frame.uTight.value = FRAME.tight;
      frame.detail = FRAME.detail;
      frame.subject = lit;
    },
  };
}
