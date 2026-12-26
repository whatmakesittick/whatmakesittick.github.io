import { Mesh, Vector3 } from 'three';
import type { Group, IUniform, MeshStandardMaterial, Object3D } from 'three';
import { lerp, smoothstep } from '@core/math';
import { anchorAt, namedGroup } from '@core/scene/parts';
import type { AssemblyState, Leg, NodeId, RouteId, SatellitePick } from '../../ids';
import { PLACES, SATELLITE, SATELLITE_SPAN, STATION_HEIGHT } from '../../model/layout';
import { LAYERS } from '../constants';
import { satelliteGeometry } from '../geometry/satellite';
import type { PartContext } from './context';
import { craftMaterial } from './craft';
import { FLARE_GLSL, Glow } from './glow';
import { KeyedPool } from './keyedPool';
import type { Pooled } from './keyedPool';
import { Fibre, LaserLink, RadioBeam, fibrePlace } from './links';
import type { LinkLook } from './links';
import { Message } from './message';
import { FIXED_ATTITUDE, GROUND_LINE, GroundArc, groundPlace, satellitePlace } from './places';
import { Thread } from './thread';

const POOL = { satellites: 6, links: 4 } as const;
const NODES_OF: Readonly<Record<RouteId, readonly NodeId[]>> = {
  ocean: ['first', 'relay', 'last'],
  near: ['first'],
};
const LIT_WITHIN = 0.05;
const ANSWER_FLIPS_FROM = 0.4;
const GLINT = { color: '#ffd9a0', px: 40, level: 0.55 } as const;
const RIPPLE = { seconds: 1.1, reach: 3.4, corePx: 1.4, haloPx: 6, haze: 0.3, lift: 0.12 } as const;
const STATION_TOP = 0.62;

export interface TripFrame {
  readonly route: RouteId;
  readonly skySeconds: number;
  readonly dishY: number;
  readonly links: number;
}

type Points = Partial<Record<NodeId, Vector3>>;

interface Craft {
  readonly mesh: Mesh;
  readonly glint: Glow;
}

interface Wiring {
  readonly key: string;
  readonly from: NodeId;
  readonly to: NodeId;
}

function keyOf({ shell, plane, place }: SatellitePick): string {
  return `${shell} ${plane} ${place}`;
}

function litOn(leg: Pick<Leg, 'from' | 'to'>, { from, to }: Wiring, share: number): number {
  const isOn = (leg.from === from && leg.to === to) || (leg.from === to && leg.to === from);
  if (!isOn) return 0;
  return smoothstep(share, 0, LIT_WITHIN) * (1 - smoothstep(share, 1 - LIT_WITHIN, 1));
}

export class Trip {
  readonly group = namedGroup('trip');
  private readonly homes: Readonly<Record<'radio' | 'laser' | 'fibre', Group>>;
  private readonly satellites: KeyedPool<Craft>;
  private readonly beams: KeyedPool<RadioBeam>;
  private readonly lasers: KeyedPool<LaserLink>;
  private readonly fibre: Fibre;
  private readonly message: Message;
  private readonly ripple: Thread;
  private readonly marks: Readonly<Record<'first' | 'last', Object3D>>;
  private readonly finishes: Readonly<Record<'first' | 'last', MeshStandardMaterial>>;
  private readonly labels: Readonly<Record<'radio' | 'laser' | 'cable', Object3D>>;
  private readonly fibreArc = new GroundArc();
  private readonly messageArc = new GroundArc();
  private readonly presence: IUniform<number>;
  private slot: number | null = null;
  private rippled = Infinity;
  private points: Points = {};

  constructor(context: PartContext, presence: IUniform<number>) {
    this.presence = presence;
    this.homes = {
      radio: namedGroup('radio', this.group),
      laser: namedGroup('laser', this.group),
      fibre: namedGroup('fibre', this.group),
    };
    this.finishes = {
      first: craftMaterial(context, 'firstSatellite'),
      last: craftMaterial(context, 'lastSatellite'),
    };
    const shape = context.tracker.track(satelliteGeometry());
    this.satellites = new KeyedPool(POOL.satellites, () => this.buildCraft(context, shape));
    this.beams = new KeyedPool(POOL.links, () => new RadioBeam(context, presence));
    this.beams.all.forEach(({ item }) => this.homes.radio.add(...item.parts));
    this.lasers = new KeyedPool(POOL.links, () => new LaserLink(context, presence));
    this.lasers.all.forEach(({ item }) => this.homes.laser.add(item.thread.mesh));
    this.fibre = new Fibre(context, presence, this.homes.fibre);
    this.message = new Message(context, presence);
    this.ripple = new Thread(
      context,
      'radio',
      64,
      { color: GLINT.color, ...RIPPLE, order: LAYERS.circles },
      presence,
    ).circle();
    this.ripple.mesh.position.y = RIPPLE.lift;
    this.group.add(...this.message.parts, this.ripple.mesh);
    this.marks = {
      first: anchorAt(this.group, 0, 0, 0),
      last: namedGroup('lastMark', this.group),
    };
    this.labels = {
      radio: anchorAt(this.homes.radio, 0, 0, 0),
      laser: anchorAt(this.homes.laser, 0, 0, 0),
      cable: anchorAt(this.homes.fibre, 0, 0, 0),
    };
    context.anchors.set('firstSatellite', this.marks.first);
    context.anchors.set('lastSatellite', this.marks.last);
    context.anchors.set('radio', this.labels.radio);
    context.anchors.set('laser', this.labels.laser);
    context.anchors.set('cable', this.labels.cable);
  }

  claimLabels(): void {
    this.homes.laser.add(this.labels.laser);
    this.homes.fibre.add(this.labels.cable);
  }

  show(state: AssemblyState, frame: TripFrame, jump: boolean): void {
    if (state.path.route !== frame.route) return;
    this.claimLabels();
    const { path, show } = state;
    const nodes = NODES_OF[frame.route];
    const keys = path.satellites.map(keyOf);
    if (this.slot !== null && this.slot !== path.slot && !jump) this.rippled = 0;
    this.slot = path.slot;
    this.satellites.want(keys, jump);
    this.points = this.pointsOf(path.satellites, nodes, frame);
    this.drawSatellites(path.satellites, frame);
    this.homes.radio.visible = show.beams;
    this.homes.laser.visible = show.lasers && nodes.length > 1;
    this.drawBeams(state, nodes, keys, frame, jump);
    this.drawLasers(state, nodes, keys, frame, jump);
    this.drawFibre(state);
    this.drawMessage(state);
    this.marks.last.visible = nodes.includes('last');
    this.drawRipple();
  }

  advance(deltaSeconds: number): boolean {
    const pools = [this.satellites, this.beams, this.lasers].map((pool) =>
      pool.advance(deltaSeconds),
    );
    const isRippling = this.rippled < RIPPLE.seconds;
    this.rippled += deltaSeconds;
    this.drawRipple();
    return isRippling || pools.includes(true);
  }

  private buildCraft(context: PartContext, shape: Mesh['geometry']): Craft {
    const mesh = new Mesh(shape, this.finishes.first);
    mesh.quaternion.copy(FIXED_ATTITUDE);
    const glint = new Glow(
      context,
      'firstSatellite',
      {
        color: GLINT.color,
        leastPx: GLINT.px,
        nearer: 0.4,
        order: LAYERS.glow,
        fragment: FLARE_GLSL,
      },
      this.presence,
    );
    this.group.add(mesh, glint.mesh);
    return { mesh, glint };
  }

  private pointsOf(
    picks: readonly SatellitePick[],
    nodes: readonly NodeId[],
    { route, skySeconds, dishY }: TripFrame,
  ): Points {
    const top = STATION_HEIGHT[route] * STATION_TOP * 100;
    return {
      boat: new Vector3(0, dishY, 0),
      station: groundPlace(PLACES.station, route, top),
      london: groundPlace(PLACES.london, route, GROUND_LINE * 100),
      ...Object.fromEntries(
        picks.map((pick, index) => [nodes[index], satellitePlace(pick, skySeconds, route)]),
      ),
    };
  }

  private at(node: NodeId): Vector3 {
    const point = this.points[node];
    if (!point) throw new Error(`No point for ${node}`);
    return point;
  }

  private drawSatellites(picks: readonly SatellitePick[], frame: TripFrame): void {
    const scale = SATELLITE_SPAN[frame.route] / SATELLITE.spanM;
    const last = picks.length > 1 ? keyOf(picks[picks.length - 1]) : null;
    this.satellites.all.forEach(({ item, key, level }) => {
      const size = smoothstep(level.value) * smoothstep(this.presence.value);
      item.mesh.visible = size > 0;
      item.glint.brightness = size * GLINT.level;
      if (key === null || size === 0) return;
      const [shell, plane, place] = key.split(' ');
      const pick = { shell, plane: Number(plane), place: Number(place) } as SatellitePick;
      item.mesh.position.copy(satellitePlace(pick, frame.skySeconds, frame.route));
      item.mesh.scale.setScalar(scale * size);
      item.mesh.material = key === last ? this.finishes.last : this.finishes.first;
      item.glint.mesh.position.copy(item.mesh.position);
    });
    this.marks.first.position.copy(this.at('first'));
    if (this.points.last) this.marks.last.position.copy(this.points.last);
  }

  private lookOf(slot: Pooled<unknown>, frame: TripFrame, lit: number): LinkLook {
    return { level: slot.level.value * frame.links, lit };
  }

  private drawBeams(
    { message, path }: AssemblyState,
    nodes: readonly NodeId[],
    keys: readonly string[],
    frame: TripFrame,
    jump: boolean,
  ): void {
    const last = nodes.length - 1;
    const wirings: readonly Wiring[] = [
      { key: `up ${keys[0]}`, from: 'boat', to: nodes[0] },
      { key: `down ${keys[last]}`, from: nodes[last], to: 'station' },
    ];
    const turned = message.where === 'server' ? smoothstep(message.share, ANSWER_FLIPS_FROM, 1) : 0;
    const widening = 1 - (message.answer ? 1 : turned);
    const scale = SATELLITE_SPAN[path.route] / SATELLITE_SPAN.ocean;
    this.beams.want(
      wirings.map(({ key }) => key),
      jump,
    );
    wirings.forEach((wiring) => {
      const slot = this.beams.of(wiring.key);
      slot?.item.draw(this.at(wiring.from), this.at(wiring.to), widening, scale);
    });
    this.beams.all.forEach((slot) => {
      const wiring = wirings.find(({ key }) => key === slot.key);
      const lit = wiring ? litOn(message, wiring, message.share) : 0;
      slot.item.look(this.lookOf(slot, frame, lit));
    });
    this.labels.radio.position.lerpVectors(this.at('boat'), this.at(nodes[0]), 0.5);
  }

  private drawLasers(
    { message }: AssemblyState,
    nodes: readonly NodeId[],
    keys: readonly string[],
    frame: TripFrame,
    jump: boolean,
  ): void {
    const wirings = nodes.slice(1).map((to, index): Wiring => {
      return { key: `${keys[index]} to ${keys[index + 1]}`, from: nodes[index], to };
    });
    this.lasers.want(
      wirings.map(({ key }) => key),
      jump,
    );
    wirings.forEach(({ key, from, to }) =>
      this.lasers.of(key)?.item.thread.straight(this.at(from), this.at(to)),
    );
    this.lasers.all.forEach((slot) => {
      const wiring = wirings.find(({ key }) => key === slot.key);
      const lit = wiring ? litOn(message, wiring, message.share) : 0;
      slot.item.look(this.lookOf(slot, frame, lit));
    });
    const spanOf = ({ from, to }: Wiring) => this.at(from).distanceTo(this.at(to));
    const longest = wirings.toSorted((a, b) => spanOf(b) - spanOf(a))[0];
    if (longest)
      this.labels.laser.position.lerpVectors(this.at(longest.from), this.at(longest.to), 0.5);
  }

  private drawFibre({ message }: AssemblyState): void {
    const arc = this.fibreArc.aim(this.at('station'), this.at('london'));
    this.fibre.draw(arc);
    const lit = litOn(message, { key: '', from: 'station', to: 'london' }, message.share);
    this.fibre.look({ level: 1, lit });
    fibrePlace(arc, 0.5, this.labels.cable.position);
  }

  private drawMessage({ message }: AssemblyState): void {
    const { from, to, kind } = message;
    const [start, end] = [this.at(from), this.at(to)];
    if (kind === 'fibre') {
      const isBack = from === 'london';
      const arc = isBack ? this.messageArc.aim(end, start) : this.messageArc.aim(start, end);
      const way = (share: number, into: Vector3) => {
        fibrePlace(arc, isBack ? 1 - share : share, into);
        return into;
      };
      this.message.show(message, way, arc.length);
      return;
    }
    const way = (share: number, into: Vector3) => into.lerpVectors(start, end, share);
    this.message.show(message, way, Math.max(start.distanceTo(end), 1e-3));
  }

  private drawRipple(): void {
    const share = this.rippled / RIPPLE.seconds;
    this.ripple.brightness = share < 1 ? (1 - share) ** 1.5 : 0;
    this.ripple.mesh.scale.setScalar(lerp(0.3, RIPPLE.reach, 1 - (1 - Math.min(share, 1)) ** 2));
  }
}
