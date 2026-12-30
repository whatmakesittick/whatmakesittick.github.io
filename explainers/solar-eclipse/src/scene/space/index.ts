import { DirectionalLight, Group, Quaternion, Vector2, Vector3 } from 'three';
import type { EarthData } from '@core/earth/earthData';
import { easeInOutCubic, lerp, smoothstep, wrapAngle } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
import type { Shadow, SpaceReading, SpaceView } from '../../ids';
import { MOON_DISTANCE_SHRINK, SHRINK_S, coneRadius, drawnDistance } from '../../model';
import { createShadowUniforms, setShadow } from '../shadowGlsl';
import { moonOnStage, turnEarth, turnMoon, vectorOf } from '../stage';
import type { SpaceWorld, WorldResources } from '../worlds';
import { DRIFT, EASE_S, PAST_THE_EARTH } from './constants';
import type { SpaceContext } from './context';
import { Ease } from './easing';
import { buildEarth } from './parts/earth';
import { buildLimbs } from './parts/limbs';
import { buildMonths } from './parts/months';
import { buildMoon } from './parts/moon';
import { buildMarkers } from './parts/pins';
import { buildAir, buildCones, buildStars } from './parts/sky';
import { buildTracks } from './parts/tracks';
import { uploader } from './parts/upload';
import { weatherMap } from './parts/weather';

const SUN_AWAY = 20;
const SUNLIGHT = 3;

interface Glide extends Omit<Shadow, 'd' | 'mu'> {
  readonly distance: number;
  readonly ground: number;
  readonly end: number;
  readonly lands: number;
  readonly roll: number;
  readonly node: number;
  readonly ring: number;
}

function glideOf({ shadow, moon, spot, months }: SpaceReading): Glide {
  const { x, y, l1, l2, tanF1, tanF2 } = shadow;
  const ground = spot?.at[2] ?? 0;
  return {
    x,
    y,
    l1,
    l2,
    tanF1,
    tanF2,
    distance: moon.distance,
    ground,
    end: spot ? ground : PAST_THE_EARTH,
    lands: spot ? 1 : 0,
    roll: months?.roll ?? 0,
    node: months?.node ?? 0,
    ring: months?.ring ?? 0,
  };
}

function between(from: Glide, to: Glide, share: number): Glide {
  const names = Object.keys(to) as (keyof Glide)[];
  const mixed = names.map((name) => [name, lerp(from[name], to[name], share)] as const);
  const node = from.node + wrapAngle(to.node - from.node) * share;
  return { ...(Object.fromEntries(mixed) as Record<keyof Glide, number>), node };
}

export function* composeSpace(
  resources: WorldResources,
  first: SpaceReading,
  _firstView: SpaceView,
  coasts: EarthData,
): Steps<SpaceWorld> {
  const { software, stillness } = resources;
  const tracker = new ResourceTracker();
  const context: SpaceContext = {
    ...resources,
    tracker,
    shadow: createShadowUniforms(),
    anchors: new Map(),
    upload: uploader(resources.renderer, tracker),
  };
  const root = namedGroup('space');
  const stage = namedGroup('stage', root);
  const globe = namedGroup('globe', stage);
  const weather = yield* weatherMap(context);
  const earth = yield* buildEarth(context, globe, coasts, weather);
  yield;
  const moon = yield* buildMoon(context, stage);
  yield;
  const pole = buildAir(context, stage);
  const cones = buildCones(context, stage);
  const stars = buildStars(context, root);
  yield;
  const tracks = buildTracks(context, globe);
  yield;
  const months = buildMonths(context, root, moon.colour);
  const markers = buildMarkers(context, stage, globe);
  const limbs = buildLimbs(context, stage);
  const spotMark = new Group();
  stage.add(spotMark);
  context.anchors.set('spot', spotMark);
  const sunLight = new DirectionalLight('#ffffff', SUNLIGHT);
  sunLight.position.set(0, 0, SUN_AWAY);
  root.add(sunLight, sunLight.target);

  const shareTrue = new Ease(SHRINK_S, stillness);
  const monthly = new Ease(EASE_S.month, stillness);
  const dressed = new Ease(EASE_S.dress, stillness);
  const middle = new Vector2();
  const [turnedFrom, turned] = [new Quaternion(), new Quaternion()];
  let reading: SpaceReading | null = null;
  let from = glideOf(first);
  let drawn = from;
  let drifting = 0;

  const draw = () => {
    if (!reading) return;
    const share = smoothstep(monthly.value);
    const target = glideOf(reading);
    const isStill = share === 1;
    drawn = isStill ? target : between(from, target, share);
    turnEarth(globe, reading.axes);
    if (!isStill)
      globe.quaternion.slerpQuaternions(turnedFrom, turned.copy(globe.quaternion), share);
    stage.rotation.z = -drawn.roll;
    pole.value.set(0, 1, 0).applyQuaternion(globe.quaternion).applyQuaternion(stage.quaternion);
    setShadow(context.shadow, { ...reading.shadow, ...drawn });
    middle.set(drawn.x, drawn.y).rotateAround(new Vector2(), -drawn.roll);
    context.shadow.uShadow.value.setX(middle.x).setY(middle.y);
    const away = drawnDistance(drawn.distance, easeInOutCubic(shareTrue.value));
    moon.mesh.position.set(drawn.x, drawn.y, away);
    turnMoon(moon.mesh, moonOnStage(reading, 1), reading.axes);
    cones.draw(drawn, new Vector3(middle.x, middle.y, away), drawn);
    limbs.place({
      moon: moon.mesh.position,
      ground: drawn.end,
      radii: {
        umbra: Math.abs(coneRadius({ ...reading.shadow, ...drawn }, 'dark', drawn.ground)),
        penumbra: coneRadius({ ...reading.shadow, ...drawn }, 'pale', drawn.ground),
      },
    });
    months.group.visible = reading.months !== null;
    if (reading.months) months.bend(drawn.distance / MOON_DISTANCE_SHRINK, drawn.node, drawn.ring);
  };

  const setState = (next: SpaceReading) => {
    const isFirst = reading === null;
    const isNewMonth = reading?.months && next.months && reading.event !== next.event;
    if (isNewMonth && !stillness) {
      from = drawn;
      turnedFrom.copy(globe.quaternion);
      monthly.value = 0;
    }
    monthly.aim(1);
    if (isFirst || !next.months) monthly.finish();
    reading = next;
    shareTrue.aim(next.distance === 'true' ? 1 : 0);
    if (isFirst) shareTrue.finish();
    earth.turn(next.axes);
    spotMark.visible = next.spot !== null;
    if (next.spot) spotMark.position.copy(vectorOf(next.spot.at));
    months.choose(next.months?.chosen ?? null);
    tracks.setState(next, isFirst);
    markers.setState(next, isFirst);
    draw();
  };

  const show = () => {
    const share = smoothstep(dressed.value);
    earth.show(share);
    moon.show(share);
  };

  stars.onBeforeRender = (
    (measure) =>
    (...frame: Parameters<typeof measure>) => {
      measure(...frame);
      limbs.face(frame[2]);
    }
  )(stars.onBeforeRender);
  setState(first);
  return {
    root,
    sunLight,
    setState,
    update(deltaSeconds) {
      const moves = [shareTrue, monthly].filter((ease) => ease.advance(deltaSeconds)).length > 0;
      if (moves) draw();
      const dresses = dressed.advance(deltaSeconds);
      if (dresses) show();
      const marks = [tracks.update(deltaSeconds), markers.update(deltaSeconds)].some(Boolean);
      const drifts = !stillness && !software;
      if (drifts) {
        drifting += deltaSeconds;
        earth.drift.value = DRIFT.reach * Math.sin(drifting * DRIFT.perSecond);
      }
      return moves || dresses || marks || drifts;
    },
    labelAnchors: () => context.anchors,
    *dress(maps) {
      yield* earth.dress(maps);
      yield* moon.dress(maps);
      dressed.aim(1);
      show();
    },
    warmUp: (compile) => compileHidden(root, compile),
    dispose() {
      root.removeFromParent();
      sunLight.dispose();
      tracker.dispose();
    },
  };
}
