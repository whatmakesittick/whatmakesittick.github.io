import { Color, DoubleSide, Mesh } from 'three';
import type { Group, Object3D, Vector3 } from 'three';
import { clamp } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { anchorAt } from '@core/scene/parts';
import type { SpaceReading } from '../../../ids';
import { fixedPoint, onEarth, trackOf } from '../../../model';
import type { DrawnTrackId } from '../../../model';
import { SPACE } from '../../../theme';
import { vectorOf } from '../../stage';
import { EASE_S, LAYERS } from '../constants';
import { level, shaded, unpicked } from '../context';
import type { SpaceContext } from '../context';
import { Ease } from '../easing';
import { TRACK_FRAGMENT, TRACK_VERTEX } from '../shaders/tracks';
import { geometryOf, stripIndex } from './strip';

const ABOVE_GROUND = 1.0026;
const POWER = { chosen: 1, other: 0.42 } as const;
const AHEAD = 0.4;
const TRACKS = [
  { event: 'aug2', tone: SPACE.trackNow, rests: 0.36 },
  { event: 'last', tone: SPACE.trackLast, rests: 0.93 },
  { event: 'feb6', tone: SPACE.trackNow, rests: 0.5 },
] as const satisfies readonly { event: DrawnTrackId; tone: string; rests: number }[];

type Track = (typeof TRACKS)[number];
type BuiltTrack = ReturnType<typeof buildTrack>;

function buildTrack(context: SpaceContext, globe: Group, { event, tone, rests }: Track) {
  const { middle, north, south } = trackOf(event);
  const places = north.flatMap((site, at) =>
    [site, south[at]].flatMap((edge) => fixedPoint(edge).map((value) => value * ABOVE_GROUND)),
  );
  const lanes = north.flatMap((_, at) => [1, -1].flatMap((side) => [side, at / north.length]));
  const geometry = geometryOf(
    { position: [3, places], aLane: [2, lanes] },
    stripIndex(north.length),
  );
  const uPower = level();
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uTone: { value: new Color(tone) }, uPower },
    {
      vertexShader: TRACK_VERTEX,
      fragmentShader: TRACK_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    },
  );
  const mesh = unpicked(new Mesh(context.tracker.track(geometry), material), LAYERS.tracks);
  mesh.name = `track ${event}`;
  globe.add(mesh);
  const points = middle.map((site) => vectorOf(fixedPoint(site)).multiplyScalar(ABOVE_GROUND));
  return {
    event,
    mesh,
    uPower,
    points,
    rest: points[Math.floor(rests * (points.length - 1))],
    ease: new Ease(EASE_S.track, context.stillness),
  };
}

type Side = 'ahead' | 'behind' | 'rest';

interface Berth {
  readonly side: Side;
  readonly at: Vector3;
}

function awayFrom(spot: Vector3, points: readonly Vector3[]): Vector3 | null {
  const gaps = points.map((point) => point.distanceTo(spot));
  const nearest = gaps.indexOf(Math.min(...gaps));
  const next = gaps.findIndex((gap, at) => at > nearest && gap >= AHEAD);
  if (next < 0) return null;
  const share = (AHEAD - gaps[next - 1]) / (gaps[next] - gaps[next - 1]);
  return points[next - 1].clone().lerp(points[next], clamp(share, 0, 1));
}

function berthBeside(spot: Vector3, { points, rest }: BuiltTrack): Berth {
  const ahead = awayFrom(spot, points);
  if (ahead) return { side: 'ahead', at: ahead };
  const behind = awayFrom(spot, points.toReversed());
  return behind ? { side: 'behind', at: behind } : { side: 'rest', at: rest };
}

class Buoy {
  readonly anchor: Object3D;
  private side: Side | null = null;
  private readonly surfacing: Ease;

  constructor(globe: Group, stillness: boolean) {
    this.anchor = anchorAt(globe, 0, 0, 0);
    this.surfacing = new Ease(EASE_S.mark, stillness, 1);
  }

  get isUp(): boolean {
    return this.surfacing.settled;
  }

  moor({ side, at }: Berth, isFirst: boolean): void {
    if (side !== this.side && !isFirst) {
      this.surfacing.restart();
      this.surfacing.aim(1);
    }
    this.side = side;
    this.anchor.position.copy(at);
  }

  advance(deltaSeconds: number): boolean {
    return this.surfacing.advance(deltaSeconds);
  }
}

export interface Tracks {
  setState(reading: SpaceReading, isFirst: boolean): void;
  update(deltaSeconds: number): boolean;
}

export function buildTracks(context: SpaceContext, globe: Group): Tracks {
  const tracks = TRACKS.map((track) => buildTrack(context, globe, track));
  const [now, last] = [0, 1].map(() => new Buoy(globe, context.stillness));
  const buoys: Partial<Record<DrawnTrackId, Buoy>> = { aug2: now, last };
  context.anchors.set('trackNow', now.anchor);
  context.anchors.set('trackLast', last.anchor);
  const paint = () =>
    tracks.forEach(({ event, mesh, uPower, ease }) => {
      uPower.value = ease.value;
      mesh.visible = ease.value > 0;
      const buoy = buoys[event];
      if (buoy) buoy.anchor.visible = mesh.visible && buoy.isUp;
    });
  return {
    setState({ tracks: { shown, chosen }, spot, axes }, isFirst) {
      const alone = chosen === 'feb6';
      const under = spot && vectorOf(onEarth(axes, spot.at));
      tracks.forEach((track) => {
        const { event, rest, ease } = track;
        const isHere = shown && (event === 'feb6') === alone;
        const power = event === chosen ? POWER.chosen : POWER.other;
        ease.aim(isHere ? power : 0);
        if (isFirst) ease.finish();
        const follows = under !== null && event === chosen;
        buoys[event]?.moor(
          follows ? berthBeside(under, track) : { side: 'rest', at: rest },
          isFirst,
        );
      });
      paint();
    },
    update(deltaSeconds) {
      const eases = [...tracks.map(({ ease }) => ease), now, last];
      const moving = eases.filter((ease) => ease.advance(deltaSeconds)).length > 0;
      if (moving) paint();
      return moving;
    },
  };
}
