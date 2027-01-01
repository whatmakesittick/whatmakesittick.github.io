import { Vector2 } from 'three';
import { lerp, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, TailReading, WindReading } from '../../ids';
import { EARTH_KM, NOSE_RE } from '../../model';
import type { FieldShape } from '../../model';
import type { World, WorldResources } from '../worlds';
import { buildAnchors } from './anchors';
import { EASE_S } from './constants';
import { level } from './context';
import type { FieldContext } from './context';
import { Fade, quickToAnswer } from './easing';
import { buildFlow } from './flow';
import { buildShells, buildWind } from './parts/air';
import { buildEarth, buildStars } from './parts/earth';
import { drawField } from './parts/fieldRows';
import { FIRST_ROW, buildLines } from './parts/lines';
import { buildPicture } from './parts/picture';
import { plasmaReading } from './parts/plasma';
import { drawRing } from './parts/ringRows';
import { buildSnap } from './parts/snap';
import { drawWindLines } from './parts/windRows';
import { waveFrontRe } from './tracing';

const SHAPE_KEYS = ['stretch', 'cut', 'island', 'xLineRe', 'plasmoidRe', 'noseRe'] as const;
const PULSE_FADES_S = { from: 100, to: 170 } as const;

type Weather = Pick<AssemblyState, 'wind' | 'tail'>;

function mixed<Reading extends TailReading | WindReading>(
  from: Reading,
  to: Reading,
  share: number,
): Reading {
  const entries = Object.entries(to).map(([key, value]) => {
    const before = from[key as keyof Reading];
    return [key, typeof value === 'number' ? lerp(before as number, value, share) : value];
  });
  return Object.fromEntries(entries) as Reading;
}

function pulseAt(seconds: number, { cut }: TailReading): number {
  return seconds > 0 && cut > 0 ? 1 - smoothstep(seconds, PULSE_FADES_S.from, PULSE_FADES_S.to) : 0;
}

function craftIn({ view }: AssemblyState): number {
  return view === 'tail' ? 1 : 0;
}

export function* composeField(resources: WorldResources, first: AssemblyState): Steps<World> {
  const tracker = new ResourceTracker();
  const flow = yield* buildFlow();
  tracker.track(flow.texture);
  const context: FieldContext = {
    ...resources,
    tracker,
    flow,
    shared: { uView: { value: new Vector2(1, 1) }, uNose: level(NOSE_RE) },
  };
  const plasma = plasmaReading();
  const root = namedGroup('field');
  const anchors = buildAnchors(root);
  const { scene, screen, warmUp } = buildPicture(context, plasma.uniforms);
  root.add(screen);
  yield;
  buildStars(context, scene, first.sun);
  const turnEarth = buildEarth(context, scene);
  yield;
  const blow = buildWind(context, scene);
  yield;
  const reach = buildShells(context, scene);
  yield;
  const lines = buildLines(context, scene);
  yield;
  const snap = buildSnap(context, scene, plasma.uniforms.uKnot);
  yield;

  const weather = new Fade(EASE_S.weather, resources.stillness, 1, quickToAnswer);
  const turned = new Fade(EASE_S.weather, resources.stillness, first.wind.south ? 1 : 0);
  const shown = new Fade(EASE_S.lines, resources.stillness, first.lines ? 1 : 0);
  const craft = new Fade(EASE_S.craft, resources.stillness, craftIn(first));
  let state = first;
  let from: Weather = first;
  let current: Weather = first;
  let traced: FieldShape | null = null;
  let driftKm = 0;

  const trace = ({ tail, wind }: Weather) => {
    const shape: FieldShape = { ...tail, noseRe: wind.noseRe };
    if (traced && SHAPE_KEYS.every((key) => traced?.[key] === shape[key])) return;
    drawField(lines.sheet, shape);
    lines.placeArrows(shape.noseRe);
    traced = shape;
  };

  const drawLines = (power: number, south: boolean, travelRe: number) => {
    lines.uLines.value = shown.value;
    if (shown.value > 0) {
      const { noseRe } = current.wind;
      trace(current);
      lines.uSouth.value = south ? 1 : -1;
      drawWindLines(lines.sheet, FIRST_ROW.wind, flow, { noseRe, south, travelRe, power });
    }
    drawRing(lines.sheet, FIRST_ROW.ring, state);
    lines.sheet.commit();
  };

  const draw = () => {
    const share = weather.value;
    const { tail: tailBefore, wind: windBefore } = from;
    const tail = share === 1 ? state.tail : mixed(tailBefore, state.tail, share);
    const wind = share === 1 ? state.wind : mixed(windBefore, state.wind, share);
    current = { tail, wind };
    const travelRe = (state.wind.travelKm + driftKm) / EARTH_KM;
    context.shared.uNose.value = wind.noseRe;
    reach(wind);
    blow(travelRe);
    turnEarth(state.sun);
    drawLines(Math.abs(turned.value * 2 - 1), turned.value > 0.5, travelRe);
    const knotRe = (tail.xLineRe * wind.noseRe) / NOSE_RE;
    lines.uKnotRe.value = knotRe;
    lines.uFront.value = waveFrontRe(state.seconds, knotRe);
    lines.uFlash.value = pulseAt(state.seconds, tail);
    snap.showCraft(craft.value);
    snap.setTime(state.seconds, wind.noseRe / NOSE_RE);
    plasma.show(state, current, travelRe);
    anchors.place({ ...state, tail, wind });
  };

  const setState = (next: AssemblyState) => {
    const { south, kms, travelKm } = state.wind;
    if (next.wind.south !== south || next.wind.kms !== kms) {
      from = current;
      weather.restart();
      if (!resources.stillness) driftKm += travelKm - next.wind.kms * state.seconds;
    }
    turned.aim(next.wind.south ? 1 : 0);
    state = next;
    shown.aim(next.lines ? 1 : 0);
    craft.aim(craftIn(next));
    draw();
  };
  setState(first);
  shown.finish();
  draw();
  yield;
  return {
    root,
    setState,
    update(deltaSeconds) {
      const moves =
        [weather, turned, shown, craft].filter((fade) => fade.advance(deltaSeconds)).length > 0;
      if (moves) draw();
      return moves;
    },
    labelAnchors: () => anchors.map,
    warmUp,
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
