import { Group } from 'three';
import { clamp, toRadians } from '@core/math';
import type { AssemblyState } from '../../../ids';
import { BIG_RADIATOR, SIDES, sideSign } from '../../../model/layout';
import type { Side } from '../../../model/layout';
import { toScene } from '../../../model/frame';
import type { ScenePoint } from '../../../model/frame';
import { SCHEME_COLORS } from '../../../theme';
import type { PartContext } from '../context';
import { ammoniaRoutes, panelRoutes } from './ammonia';
import { chained, flowMeshes, flowUniforms } from './flowMaterial';
import type { FlowLine, FlowLook } from './flowMaterial';
import { PIPE, exchangerPorts } from './places';
import { roundedRoute } from './route';
import { waterLines } from './water';

const { warm, cold, water } = SCHEME_COLORS.dark;
const AMMONIA: FlowLook = { cold, warm };
const WATER_LOOK: FlowLook = { cold: water, warm: '#e9c46a' };
const LOOP_GROUP = { port: 'loopB', starboard: 'loopA' } as const;
const SUPPLY_TONE = 0.12;
const FAR_BEND = 0.25;
const FINE = { radius: 0.02, slim: 0.55 } as const;
const FADE_SECONDS = 0.4;
const PACK_PIPE = 0.035;
const MAIN_LINE_WIDENING = 1.7;
const [HINGE_X, HINGE_Y] = toScene(BIG_RADIATOR.axis);

function outsideLines(side: Side): FlowLine[] {
  const routes = ammoniaRoutes(side);
  const { ammoniaIn, ammoniaOut } = exchangerPorts(side);
  const radius = PIPE.ammonia + PIPE.drawn;
  const line = (points: readonly ScenePoint[], from: number, to = from): FlowLine => ({
    route: roundedRoute(points, FAR_BEND),
    warmth: [from, to],
    radius,
    slim: MAIN_LINE_WIDENING,
  });
  const main = chained([
    line(routes.supply, SUPPLY_TONE),
    line([ammoniaIn, ammoniaOut], SUPPLY_TONE, 1),
    line(routes.back, 1),
    line(routes.toPanels, 1),
  ]);
  const { start } = main[main.length - 1];
  return [...main, { ...line(routes.bypass, 1), start }, { ...line(routes.fromPanels, 0), start }];
}

export interface Coolant {
  readonly root: Group;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number): boolean;
}

export function* buildCoolant(context: PartContext): Generator<void, Coolant, void> {
  const root = new Group();
  const loops = { port: flowUniforms(), starboard: flowUniforms() };
  const packs = { port: new Group(), starboard: new Group() };
  for (const side of SIDES) {
    root.add(flowMeshes(context, LOOP_GROUP[side], AMMONIA, loops[side], outsideLines(side)));
    yield;
    const lines = panelRoutes(side).map(({ points, tone, start, fine }): FlowLine => ({
      route: roundedRoute(points, 0),
      warmth: tone,
      start,
      radius: fine ? FINE.radius : PACK_PIPE,
      slim: fine ? FINE.slim : 1,
    }));
    packs[side].position.set(HINGE_X, HINGE_Y, sideSign(side) * BIG_RADIATOR.packY);
    packs[side].add(flowMeshes(context, LOOP_GROUP[side], AMMONIA, loops[side], lines));
    root.add(packs[side]);
    yield;
  }
  const water = { port: flowUniforms(), starboard: flowUniforms() };
  for (const side of SIDES)
    root.add(flowMeshes(context, 'waterLoop', WATER_LOOK, water[side], waterLines[side](), false));
  const all = [...Object.values(loops), ...Object.values(water)];
  let wanted = 0;
  let shown = -1;
  return {
    root,
    update(deltaSeconds) {
      if (shown === wanted) return false;
      const step = deltaSeconds / FADE_SECONDS;
      shown = clamp(wanted, Math.max(0, shown) - step, Math.max(0, shown) + step);
      all.forEach(({ uShow }) => {
        uShow.value = shown;
      });
      root.visible = shown > 0;
      return true;
    },
    setState({ run, view }) {
      wanted = view.coolant ? 1 : 0;
      const { loops: reading, wings } = run;
      for (const side of SIDES) {
        loops[side].uTravel.value = reading[side].travel;
        loops[side].uFlow.value = reading[side].flow;
        packs[side].rotation.z = -clamp(
          toRadians(wings[side].joint),
          -BIG_RADIATOR.limit,
          BIG_RADIATOR.limit,
        );
      }
      water.port.uTravel.value = reading.rackWater.travel;
      water.port.uFlow.value = reading.rackWater.flow;
      water.starboard.uTravel.value = reading.starboard.travel;
    },
  };
}
