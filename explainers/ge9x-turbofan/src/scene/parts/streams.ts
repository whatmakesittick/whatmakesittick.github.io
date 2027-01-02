import {
  AdditiveBlending,
  Color,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
} from 'three';
import type { Group, Object3D, Vector3 } from 'three';
import { FULL_TURN, clamp, lerp, toRadians } from '@core/math';
import { registered } from '@core/scene/meshes';
import type { PartId } from '../../ids';
import { CUT, LOOK, STREAMS } from '../constants';
import type { StreamTable } from '../geometry/streamPaths';
import { radiusAtX } from '../geometry/streamPaths';
import type { PartContext } from './context';
import { polar } from './context';

const HALF_TURN = Math.PI;
const QUARTER_TURN = Math.PI / 2;

export interface StreamLook {
  readonly part: Extract<PartId, 'coldStream' | 'hotStream'>;
  readonly buffer: number;
  readonly width: number;
  readonly length: number;
  readonly alpha: number;
  readonly speed: number;
  readonly marker: string;
  readonly gather: boolean;
  readonly reversedAlpha: number;
  readonly reversedWidth: number;
}

export interface StreamFrame {
  playing: boolean;
  deltaSeconds: number;
  speed: number;
  blend: number;
  gap: number;
  count: number;
  markerX: number;
}

export const SHELL_CENTRE = QUARTER_TURN - CUT.centre;
export const CORE_CENTRE = QUARTER_TURN - CUT.coreCentre;

export function wrapped(around: number): number {
  return around - FULL_TURN * Math.floor((around + HALF_TURN) / FULL_TURN);
}

export function avoided(around: number, gap: number): number {
  if (gap <= 0) return around;
  return Math.sign(around || 1) * (gap + (Math.abs(around) * (HALF_TURN - gap)) / HALF_TURN);
}

export function gathered(angle: number, swirl: number, gap: number): number {
  const free = wrapped(angle + swirl - CORE_CENTRE);
  if (gap <= 0) return free;
  const inside =
    wrapped(angle - CORE_CENTRE) * ((gap * STREAMS.gatherShare) / HALF_TURN) +
    Math.sin(swirl) * gap * STREAMS.gatherDrift;
  return lerp(free, inside, Math.min(1, gap / CUT.coreHalfAngle));
}

export interface Sample {
  mapped: number;
  x: number;
  r: number;
  swirl: number;
  speed: number;
  red: number;
  green: number;
  blue: number;
}

export function sampleTable(
  table: StreamTable,
  along: number,
  share: number,
  target: Sample,
): Sample {
  const scaled = clamp(along, 0, 1) * (table.samples - 1);
  const index = Math.min(table.samples - 2, Math.floor(scaled));
  const f = scaled - index;
  const next = index + 1;
  const offset = (share * 2 - 1) * lerp(table.half[index], table.half[next], f);
  target.x =
    lerp(table.x[index], table.x[next], f) + lerp(table.nx[index], table.nx[next], f) * offset;
  target.r =
    lerp(table.r[index], table.r[next], f) + lerp(table.nr[index], table.nr[next], f) * offset;
  target.swirl = lerp(table.swirl[index], table.swirl[next], f);
  target.speed = lerp(table.speed[index], table.speed[next], f);
  target.red = lerp(table.colour[index * 3], table.colour[next * 3], f);
  target.green = lerp(table.colour[index * 3 + 1], table.colour[next * 3 + 1], f);
  target.blue = lerp(table.colour[index * 3 + 2], table.colour[next * 3 + 2], f);
  return target;
}

export class StreamMarker {
  readonly bead: Mesh;
  private readonly table: StreamTable;

  constructor(context: PartContext, parent: Group, look: StreamLook, table: StreamTable) {
    this.table = table;
    const colour = new Color(look.marker);
    const blending = LOOK.additive ? AdditiveBlending : NormalBlending;
    const beadMaterial = registered(
      context,
      look.part,
      new MeshBasicMaterial({ color: colour, toneMapped: false }),
    );
    this.bead = new Mesh(
      context.tracker.track(new SphereGeometry(STREAMS.beadRadius, 16, 12)),
      beadMaterial,
    );
    this.bead.name = `${look.part}Marker`;
    const ringMaterial = registered(
      context,
      look.part,
      new MeshBasicMaterial({
        color: colour,
        transparent: true,
        opacity: STREAMS.ringOpacity,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const ring = new Mesh(
      context.tracker.track(new TorusGeometry(STREAMS.ringRadius, STREAMS.ringTube, 6, 40)),
      ringMaterial,
    );
    const glowMaterial = registered(
      context,
      look.part,
      new SpriteMaterial({
        map: context.textures.glow,
        color: colour,
        blending,
        depthWrite: false,
        transparent: true,
        opacity: STREAMS.glowOpacity,
      }),
    );
    const glow = new Sprite(glowMaterial);
    glow.scale.setScalar(STREAMS.glowSize);
    this.bead.add(ring, glow);
    parent.add(this.bead);
  }

  place(x: number): void {
    const radius = radiusAtX(this.table, x);
    const [px, py, pz] = polar(x, radius, toRadians(STREAMS.markerAngle));
    this.bead.position.set(px, py, pz);
  }

  moveTo(point: Vector3): void {
    this.bead.position.copy(point);
  }

  get anchor(): Object3D {
    return this.bead;
  }
}
