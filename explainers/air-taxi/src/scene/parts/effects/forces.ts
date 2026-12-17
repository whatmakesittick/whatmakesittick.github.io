import { Group, Object3D, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { smoothstep } from '@core/math';
import type { FlightReading } from '../../../ids';
import { FORCE_M_PER_WEIGHT } from '../../../model/forces';
import type { PartContext } from '../context';
import type { DiscFrame } from '../types';
import { ArrowSprite, CentreMark, RingSprite } from './arrows';
import type { ViewportUniform } from './arrows';
import {
  CENTRE_MARK,
  COLUMN_BASE,
  COLUMN_SHAPE,
  COMPONENT_SHAPE,
  DASH_M,
  PUSH_HIDE_TILT_DEG,
  PUSH_M_PER_WEIGHT,
  PUSH_SHAPE,
  PUSH_STATION_INDEX,
  RENDER_ORDER,
  RING_HEIGHT_M,
  SHORTFALL_SHAPE,
} from './constants';
import type { EffectsPalette } from './palette';

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const FORWARD = new Vector3(1, 0, 0);
const MIN_COMPONENT_M = 0.12;
const MIN_SHORTFALL = 0.004;

export interface PushLayout {
  readonly direction: [number, number];
  length: number;
  up: number;
  forward: number;
  opacity: number;
}

export function emptyPush(): PushLayout {
  return { direction: [0, 1], length: 0, up: 0, forward: 0, opacity: 0 };
}

export function pushLayout(flight: FlightReading, target: PushLayout = emptyPush()): PushLayout {
  const { propUp, propForward, propTotal } = flight.forces;
  const size = Math.max(Math.hypot(propUp, propForward), 1e-6);
  target.direction[0] = propForward / size;
  target.direction[1] = propUp / size;
  target.length = PUSH_M_PER_WEIGHT * propTotal;
  target.up = PUSH_M_PER_WEIGHT * propUp;
  target.forward = PUSH_M_PER_WEIGHT * propForward;
  target.opacity = smoothstep(
    flight.tiltEffective,
    PUSH_HIDE_TILT_DEG.gone,
    PUSH_HIDE_TILT_DEG.full,
  );
  return target;
}

export class ForceArrows {
  readonly group = new Group();
  readonly anchor = new Object3D();
  private readonly column: ArrowSprite;
  private readonly shortfall: ArrowSprite;
  private readonly weight: ArrowSprite;
  private readonly ring: RingSprite;
  private readonly centre: CentreMark;
  private readonly push: ArrowSprite;
  private readonly pushUp: ArrowSprite;
  private readonly pushForward: ArrowSprite;
  private readonly base = new Vector3(...COLUMN_BASE);
  private readonly lift = new Vector3(...COLUMN_BASE).addScaledVector(UP, CENTRE_MARK.gapM);
  private readonly hang = new Vector3(...COLUMN_BASE).addScaledVector(DOWN, CENTRE_MARK.gapM);
  private readonly point = new Vector3();
  private readonly direction = new Vector3();
  private readonly layout = emptyPush();
  private palette: EffectsPalette;

  constructor(
    context: PartContext,
    geometry: BufferGeometry,
    viewport: ViewportUniform,
    palette: EffectsPalette,
  ) {
    const arrow = (shape = COLUMN_SHAPE, head = true, dash = 0, hatch = 0) =>
      new ArrowSprite(context, geometry, viewport, {
        shape,
        head,
        dash,
        hatch,
        renderOrder: RENDER_ORDER.arrows,
      });
    this.column = arrow();
    this.shortfall = arrow(SHORTFALL_SHAPE, false, 0, DASH_M.shortfall);
    this.weight = arrow();
    this.push = arrow(PUSH_SHAPE);
    this.pushUp = arrow(COMPONENT_SHAPE, true, DASH_M.component);
    this.pushForward = arrow(COMPONENT_SHAPE, true, DASH_M.component);
    this.ring = new RingSprite(context, geometry, viewport, [
      RENDER_ORDER.ringBack,
      RENDER_ORDER.ringFront,
    ]);
    this.centre = new CentreMark(context, geometry, viewport, RENDER_ORDER.centre);
    this.centre.place(this.base);
    this.anchor.position.copy(this.lift).addScaledVector(UP, RING_HEIGHT_M);
    this.group.add(
      ...this.ring.meshes,
      this.centre.mesh,
      this.column.mesh,
      this.shortfall.mesh,
      this.weight.mesh,
      this.push.mesh,
      this.pushUp.mesh,
      this.pushForward.mesh,
      this.anchor,
    );
    this.palette = palette;
    this.restyle(palette);
  }

  restyle(palette: EffectsPalette): void {
    this.palette = palette;
    [this.column, this.shortfall, this.weight, this.push, this.pushUp, this.pushForward].forEach(
      (sprite) => sprite.style(palette),
    );
    this.ring.style(palette);
    this.centre.style(palette);
    this.weight.colour(palette.weight);
    this.shortfall.colour(palette.shortfall);
    this.push.colour(palette.propLift);
    this.pushUp.colour(palette.propLift);
    this.pushForward.colour(palette.propLift);
  }

  update(flight: FlightReading, discs: readonly DiscFrame[]): void {
    this.layoutColumn(flight);
    this.layoutPush(flight, discs[PUSH_STATION_INDEX]);
  }

  private layoutColumn(flight: FlightReading): void {
    const { wing, heldUp, shortfall } = flight.forces;
    const held = FORCE_M_PER_WEIGHT * heldUp;
    this.column.colour(this.palette.wingLift, this.palette.propLift, FORCE_M_PER_WEIGHT * wing);
    this.column.place(this.lift, UP, held);
    this.point.copy(this.lift).addScaledVector(UP, held);
    const missing = shortfall > MIN_SHORTFALL ? FORCE_M_PER_WEIGHT * shortfall : 0;
    this.shortfall.place(this.point, UP, missing);
    this.weight.place(this.hang, DOWN, FORCE_M_PER_WEIGHT);
    this.point.copy(this.lift).addScaledVector(UP, RING_HEIGHT_M);
    this.ring.place(this.point, UP);
  }

  private layoutPush(flight: FlightReading, disc: DiscFrame | undefined): void {
    const layout = pushLayout(flight, this.layout);
    if (!disc) {
      this.push.place(this.base, UP, 0);
      return;
    }
    const [hx, hy, hz] = disc.centre;
    this.point.set(hx, hy, hz);
    this.direction.set(layout.direction[0], layout.direction[1], 0);
    this.push.place(this.point, this.direction, layout.length, layout.opacity);
    const split = layout.up > MIN_COMPONENT_M && layout.forward > MIN_COMPONENT_M;
    const opacity = split ? layout.opacity : 0;
    this.pushUp.place(this.point, UP, layout.up, opacity);
    this.point.addScaledVector(UP, layout.up);
    this.pushForward.place(this.point, FORWARD, layout.forward, opacity);
  }
}
