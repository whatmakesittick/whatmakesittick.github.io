import { Color, DoubleSide, Mesh } from 'three';
import type { Group, Object3D, Vector3 } from 'three';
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

function pointAhead(points: readonly Vector3[], spot: Vector3): Vector3 {
  let nearest = 0;
  points.forEach((point, at) => {
    if (point.distanceToSquared(spot) < points[nearest].distanceToSquared(spot)) nearest = at;
  });
  const isAway = (point: Vector3) => point.distanceTo(spot) >= AHEAD;
  return points.slice(nearest).find(isAway) ?? points.findLast(isAway) ?? points[nearest];
}

export interface Tracks {
  setState(reading: SpaceReading, isFirst: boolean): void;
  update(deltaSeconds: number): boolean;
}

export function buildTracks(context: SpaceContext, globe: Group): Tracks {
  const tracks = TRACKS.map((track) => buildTrack(context, globe, track));
  const anchors: Partial<Record<DrawnTrackId, Object3D>> = {
    aug2: anchorAt(globe, 0, 0, 0),
    last: anchorAt(globe, 0, 0, 0),
  };
  context.anchors.set('trackNow', anchors.aug2 as Object3D);
  context.anchors.set('trackLast', anchors.last as Object3D);
  const paint = () =>
    tracks.forEach(({ event, mesh, uPower, ease }) => {
      uPower.value = ease.value;
      mesh.visible = ease.value > 0;
      const anchor = anchors[event];
      if (anchor) anchor.visible = mesh.visible;
    });
  return {
    setState({ tracks: { shown, chosen }, spot, axes }, isFirst) {
      const alone = chosen === 'feb6';
      const under = spot && vectorOf(onEarth(axes, spot.at));
      tracks.forEach(({ event, points, rest, ease }) => {
        const isHere = shown && (event === 'feb6') === alone;
        const power = event === chosen ? POWER.chosen : POWER.other;
        ease.aim(isHere ? power : 0);
        if (isFirst) ease.finish();
        anchors[event]?.position.copy(under && event === chosen ? pointAhead(points, under) : rest);
      });
      paint();
    },
    update(deltaSeconds) {
      const moving = tracks.filter(({ ease }) => ease.advance(deltaSeconds)).length > 0;
      if (moving) paint();
      return moving;
    },
  };
}
