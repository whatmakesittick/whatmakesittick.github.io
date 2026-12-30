import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { Group, Object3D } from 'three';
import { clamp, lerp } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import { anchorAt, namedGroup } from '@core/scene/parts';
import type { AssemblyState, MapLine, MapReading, OutcomeReading, Point } from '../../ids';
import { MOMENTS } from '../../model/moments';
import { trackOf } from '../../model/moonPath';
import { EARTH_RADIUS_KM, MAP_KM, MOON_RADIUS_KM } from '../../model/scale';
import { ROUTE } from '../../theme';
import { LAYERS } from '../constants';
import { BEACON_FRAGMENT, BEACON_VERTEX } from '../shaders/beacons';
import { COVERING, level, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';
import { Easing } from './easing';
import { Ribbon, refined } from './ribbon';

const GLIDE_S = 0.25;
const EARTH = EARTH_RADIUS_KM / MAP_KM;
const MOON = MOON_RADIUS_KM / MAP_KM;
const LEAST_PX = { earth: 46, moon: 30, marker: 30 } as const;
const LOOP_SHARE = -1;
const REFINED = 5;
const FLOWN_LABEL = 0.75;
const TONES: Readonly<Record<OutcomeReading['kind'], string>> = {
  home: ROUTE.real,
  miss: ROUTE.miss,
  steep: ROUTE.steep,
};
const WIDE = {
  chosen: { power: 0.72, pixels: 1.5, metres: 0.42 },
  real: { power: 0.36, pixels: 0.75 },
  neighbour: { power: 0.06, pixels: 0.55 },
  loop: { power: 0.6, pixels: 1.1, metres: 0.3 },
} as const;

function beaconGeometry(): BufferGeometry {
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  const kinds = [
    [0, EARTH, LEAST_PX.earth],
    [1, MOON, LEAST_PX.moon],
    [2, 0, LEAST_PX.marker],
  ] as const;
  const geometry = new BufferGeometry();
  const places = kinds.flatMap(() => corners.flatMap(([x, y]) => [x, y, 0]));
  const facts = kinds.flatMap((kind) => corners.flatMap(() => [...kind]));
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  geometry.setAttribute('aFacts', new BufferAttribute(new Float32Array(facts), 3));
  geometry.setIndex(kinds.flatMap((_, at) => [0, 1, 2, 0, 2, 3].map((corner) => at * 4 + corner)));
  return geometry;
}

function nearestShare(line: MapLine, [x, , z]: Point, from: number, to: number): number {
  let best = from;
  let least = Infinity;
  for (let at = from; at < to; at += 1) {
    const [ax, , az] = line[at];
    const [bx, , bz] = line[at + 1];
    const [dx, dz] = [bx - ax, bz - az];
    const long = dx * dx + dz * dz || 1;
    const share = clamp(((x - ax) * dx + (z - az) * dz) / long, 0, 1);
    const away = (ax + dx * share - x) ** 2 + (az + dz * share - z) ** 2;
    if (away >= least) continue;
    least = away;
    best = at + share;
  }
  return best / (line.length - 1);
}

export function reachedShare(map: MapReading, seconds: number): number {
  const { chosen, orion, pass } = map;
  if (seconds <= MOMENTS.pushEnd) {
    const flown = (seconds - MOMENTS.core) / (MOMENTS.pushEnd - MOMENTS.core);
    return LOOP_SHARE + clamp(flown, 0, 1);
  }
  const middle = (chosen.length - 1) / 2;
  const outward = seconds < trackOf(pass).closestSeconds;
  return outward
    ? nearestShare(chosen, orion, 0, middle)
    : nearestShare(chosen, orion, middle, chosen.length - 1);
}

function farthest(line: MapLine): Point {
  return line.reduce((far, point) => (Math.hypot(...point) > Math.hypot(...far) ? point : far));
}

export interface PathMap extends SceneUnit {
  readonly group: Group;
  readonly labels: Readonly<Record<'firstDay' | 'flownPath', Object3D>>;
}

export function buildMap(context: PartContext): PathMap {
  const group = namedGroup('map');
  const { tracker, stillness } = context;
  const hiding = registered(context, UNDIMMED_GROUP, new MeshBasicMaterial({ colorWrite: false }));
  const [earthBody, moonBody] = [EARTH, MOON].map((radius) => {
    const body = new Mesh(tracker.track(new SphereGeometry(radius, 40, 24)), hiding);
    body.renderOrder = LAYERS.dome + 1;
    group.add(body);
    return body;
  });
  earthBody.name = 'earthBody';
  const uPlaces = { value: [new Vector3(), new Vector3(), new Vector3()] };
  const uView = { value: new Vector2(1, 1) };
  const uDots = level(1);
  const beacons = unpicked(
    new Mesh(
      tracker.track(beaconGeometry()),
      shaded(
        context,
        UNDIMMED_GROUP,
        { uPlaces, uView, uDots },
        {
          vertexShader: BEACON_VERTEX,
          fragmentShader: BEACON_FRAGMENT,
          ...COVERING,
          depthTest: false,
        },
      ),
    ),
  );
  beacons.renderOrder = LAYERS.glow;
  beacons.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(uView.value);
    uDots.value = renderer.getPixelRatio();
  };
  const labels = { firstDay: anchorAt(group, 0, 0, 0), flownPath: anchorAt(group, 0, 0, 0) };
  context.anchors.set('firstDay', labels.firstDay).set('flownPath', labels.flownPath);
  group.add(beacons);

  const glide = new Easing(GLIDE_S, stillness);
  let ribbon: Ribbon | null = null;
  let from: MapLine = [];
  let shown: MapLine = [];
  let map: MapReading | null = null;

  const writeChosen = () => {
    if (!ribbon || !map) return;
    const { chosen, outcome } = map;
    const share = glide.value;
    shown = chosen.map(([x, y, z], at) => {
      const [fromX, , fromZ] = from[at] ?? chosen[at];
      return [lerp(fromX, x, share), y, lerp(fromZ, z, share)];
    });
    ribbon.write(map.neighbours.length + 2, {
      ...WIDE.chosen,
      points: shown,
      tone: TONES[outcome],
      shareAt: (at) => at / (shown.length - 1),
    });
  };

  const draw = (first: MapReading): Ribbon => {
    const { real, chosen, neighbours } = first;
    const loop = refined(first.firstDay, REFINED);
    const sizes = [...neighbours, real, loop, chosen].map(({ length }) => length);
    const lines = new Ribbon(context, sizes, LAYERS.trail);
    const after = neighbours.length;
    neighbours.forEach((points, at) =>
      lines.write(at, { ...WIDE.neighbour, points, tone: ROUTE.ghost }),
    );
    lines.write(after, { ...WIDE.real, points: real, tone: ROUTE.real });
    lines.write(after + 1, {
      ...WIDE.loop,
      points: loop,
      tone: ROUTE.real,
      shareAt: (at) => LOOP_SHARE + at / (loop.length - 1),
    });
    labels.firstDay.position.set(...farthest(loop));
    labels.flownPath.position.set(...real[Math.floor(real.length * FLOWN_LABEL)]);
    group.add(lines.mesh);
    return lines;
  };

  return {
    group,
    labels,
    update(deltaSeconds) {
      if (!group.visible || !glide.advance(deltaSeconds)) return false;
      writeChosen();
      return true;
    },
    setState({ map: next, seconds }: AssemblyState) {
      group.visible = next !== null;
      if (!next) {
        map = null;
        return;
      }
      const isNew = !map || map.pass !== next.pass;
      from = map ? shown : next.chosen;
      const wasShown = map !== null;
      map = next;
      ribbon ??= draw(next);
      if (isNew) {
        if (wasShown) glide.restart();
        else glide.aim(1);
        writeChosen();
      }
      ribbon.reached.value = reachedShare(next, seconds);
      const [earth, moon, orion] = uPlaces.value;
      earth.set(0, 0, 0);
      moon.set(...next.moon);
      moonBody.position.copy(moon);
      orion.set(...next.orion);
    },
  };
}
