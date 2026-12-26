import { Mesh, Quaternion, Vector3 } from 'three';
import type { Group, IUniform, Object3D } from 'three';
import { lerp, smoothstep } from '@core/math';
import { namedGroup } from '@core/scene/parts';
import type { PartId, RaceReading } from '../../ids';
import { BOAT_AT, PLACES, SATELLITE, SATELLITE_SPAN } from '../../model/layout';
import { RACES } from '../../model/race';
import { EARTH_RADIUS, ORBIT_HEIGHT, directionOf } from '../../model/scale';
import { MEDIA } from '../../theme';
import { LAYERS } from '../constants';
import { satelliteGeometry } from '../geometry/satellite';
import type { PartContext } from './context';
import { craftMaterial } from './craft';
import { BEACON_GLSL, FLARE_GLSL, Glow } from './glow';
import { EARTH_MIDDLE, FIXED_ATTITUDE, GROUND_LINE } from './places';
import { Thread } from './thread';

const STEPS = 120;
const MOST_SATELLITES = 7;
const REST = { corePx: 1.3, haloPx: 6, haze: 0.3, order: LAYERS.links } as const;
const REST_LEVEL = 0.5;
const RUN = {
  corePx: 3.4,
  haloPx: 12,
  haze: 0.45,
  order: LAYERS.trails,
  tailed: true,
  solid: true,
} as const;
const RUN_LEVEL = 1.1;
const HEAD_PX = 30;
const FLASH = { px: 90, decayMs: 1.6 } as const;
const GLINT = { color: '#ffd9a0', px: 34, level: 0.45 } as const;

type Way = (share: number, into: Vector3) => Vector3;

class Lane {
  private readonly rest: Thread;
  private readonly run: Thread;
  private readonly head: Glow;
  private readonly flash: Glow;
  private readonly way: Way;

  constructor(
    context: PartContext,
    group: Group,
    part: 'laser' | 'cable',
    way: Way,
    presence: IUniform<number>,
  ) {
    const color = part === 'laser' ? MEDIA.laser : MEDIA.fibre;
    this.way = way;
    this.rest = new Thread(context, part, STEPS, { color, ...REST }, presence);
    this.rest.brightness = REST_LEVEL;
    this.run = new Thread(context, part, STEPS, { color, ...RUN }, presence);
    this.run.brightness = RUN_LEVEL;
    const glow = { color, order: LAYERS.message, nearer: 1.4 } as const;
    this.head = new Glow(
      context,
      part,
      { ...glow, leastPx: HEAD_PX, fragment: BEACON_GLSL },
      presence,
    );
    this.flash = new Glow(
      context,
      part,
      { ...glow, leastPx: FLASH.px, fragment: FLARE_GLSL },
      presence,
    );
    group.add(this.rest.mesh, this.run.mesh, this.head.mesh, this.flash.mesh);
  }

  lay(): void {
    this.rest.draw(this.way);
    this.run.draw(this.way);
    this.way(1, this.flash.mesh.position);
  }

  show(share: number, sinceWonMs: number | null): void {
    this.run.show(0, share);
    this.way(share, this.head.mesh.position);
    this.flash.brightness = sinceWonMs === null ? 0 : Math.exp(-sinceWonMs / FLASH.decayMs);
  }
}

export class Race {
  readonly group: Group = namedGroup('race');
  private readonly satellites: readonly { readonly mesh: Mesh; readonly glint: Glow }[];
  private readonly space: Lane;
  private readonly glass: Lane;
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly attitude = new Quaternion();
  private readonly presence: IUniform<number>;
  private laid: string | null = null;
  private angle = 1;
  private count = 0;

  constructor(context: PartContext, presence: IUniform<number>) {
    this.presence = presence;
    this.group.position.copy(EARTH_MIDDLE);
    this.space = new Lane(context, this.group, 'laser', this.overhead, presence);
    this.glass = new Lane(context, this.group, 'cable', this.alongGround, presence);
    const shape = context.tracker.track(satelliteGeometry());
    const material = craftMaterial(context, 'laser');
    this.satellites = Array.from({ length: MOST_SATELLITES }, () => {
      const mesh = new Mesh(shape, material);
      const glint = new Glow(
        context,
        'laser',
        { color: GLINT.color, leastPx: GLINT.px, order: LAYERS.glow, fragment: FLARE_GLSL },
        presence,
      );
      glint.brightness = GLINT.level;
      this.group.add(mesh, glint.mesh);
      return { mesh, glint };
    });
  }

  turn(ground: Quaternion): void {
    this.group.quaternion.copy(ground);
    this.attitude.copy(ground).invert().multiply(FIXED_ATTITUDE);
  }

  show(race: RaceReading, anchors: ReadonlyMap<PartId, Object3D>): void {
    if (this.laid !== race.id) this.lay(race);
    const winnerMs = Math.min(race.spaceMs, race.glassMs);
    const since = race.ms >= winnerMs ? race.ms - winnerMs : null;
    const isSpaceFirst = race.spaceMs <= race.glassMs;
    this.space.show(race.spaceShare, isSpaceFirst ? since : null);
    this.glass.show(race.glassShare, isSpaceFirst ? null : since);
    this.pose();
    this.claim(anchors.get('laser'), this.overhead);
    this.claim(anchors.get('cable'), this.alongGround);
  }

  pose(): void {
    const scale = (SATELLITE_SPAN.ocean / SATELLITE.spanM) * smoothstep(this.presence.value);
    this.satellites.forEach(({ mesh, glint }, index) => {
      const isUsed = index < this.count;
      mesh.visible = isUsed;
      glint.mesh.visible = isUsed;
      if (!isUsed) return;
      this.along(index / (this.count - 1), EARTH_RADIUS + ORBIT_HEIGHT, mesh.position);
      mesh.quaternion.copy(this.attitude);
      mesh.scale.setScalar(Math.max(scale, 1e-5));
      glint.mesh.position.copy(mesh.position);
    });
  }

  private lay({ id }: RaceReading): void {
    const places = { ...PLACES, boat: BOAT_AT.ocean };
    this.from.set(...directionOf(places[RACES[id].from]));
    this.to.set(...directionOf(places[RACES[id].to]));
    this.angle = this.from.angleTo(this.to);
    this.count = RACES[id].satellites;
    this.laid = id;
    this.space.lay();
    this.glass.lay();
  }

  private claim(anchor: Object3D | undefined, way: Way): void {
    if (!anchor) return;
    this.group.add(anchor);
    way(0.5, anchor.position);
  }

  private along(share: number, radius: number, into: Vector3): Vector3 {
    const sine = Math.sin(this.angle);
    return into
      .copy(this.from)
      .multiplyScalar(Math.sin((1 - share) * this.angle) / sine)
      .addScaledVector(this.to, Math.sin(share * this.angle) / sine)
      .multiplyScalar(radius);
  }

  private readonly alongGround: Way = (share, into) =>
    this.along(share, EARTH_RADIUS + GROUND_LINE, into);

  private readonly overhead: Way = (share, into) => {
    const arc = this.angle * (EARTH_RADIUS + ORBIT_HEIGHT);
    const travelled = share * (arc + 2 * ORBIT_HEIGHT);
    const climbed = Math.min(1, travelled / ORBIT_HEIGHT);
    const fallen = Math.max(0, (travelled - ORBIT_HEIGHT - arc) / ORBIT_HEIGHT);
    const across = Math.min(1, Math.max(0, (travelled - ORBIT_HEIGHT) / arc));
    const height = lerp(GROUND_LINE, ORBIT_HEIGHT, climbed - fallen);
    return this.along(across, EARTH_RADIUS + height, into);
  };
}
