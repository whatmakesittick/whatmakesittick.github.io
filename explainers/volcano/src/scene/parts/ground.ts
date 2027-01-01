import {
  DataTexture,
  DataUtils,
  FrontSide,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RGBAFormat,
  Vector4,
} from 'three';
import type { BufferGeometry, Group } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { smoothstep } from '@core/math';
import { VENT_IDS } from '../../ids';
import type { AssemblyState, PhaseId } from '../../ids';
import { DOME_M, VENTS, toUnits } from '../../model';
import { LAYERS } from '../constants';
import { FLOW_BOX, FLOW_CELLS, flowMap } from '../geometry/flowMap';
import type { FlowMap } from '../geometry/flowMap';
import { collarGrid, landGrid } from '../geometry/landGrid';
import type { GridPlan } from '../geometry/landGrid';
import {
  GLASS_FRAGMENT,
  GLASS_VERTEX,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
} from '../shaders/groundShader';
import { shaded, unpicked } from './context';
import type { PartContext, Quality, SceneUnit } from './context';
import type { Terrain } from './terrain';

const GRIDS: Readonly<Record<Quality, GridPlan>> = {
  software: { fine: 0.36, coarse: 1.2, rings: 9 },
  small: { fine: 0.25, coarse: 0.9, rings: 11 },
  full: { fine: 0.22, coarse: 0.8, rings: 12 },
};
const COLLAR_STEP: Readonly<Record<Quality, number>> = { software: 0.08, small: 0.05, full: 0.036 };
const BYTE = 255;
const CHANNELS = 4;
const HOT_FOUNTAIN_M = 60;
const DULL_HEAT = 0.55;

function flowTextures(flow: FlowMap): readonly [flow: DataTexture, channels: DataTexture] {
  const { columns, rows } = FLOW_CELLS;
  const flowing = new Uint16Array(columns * rows * CHANNELS);
  const channels = new Uint8Array(columns * rows * CHANNELS);
  for (let cell = 0; cell < columns * rows; cell += 1) {
    const { arrival, along, wayX, wayZ, first, turned, streams, open } = flow;
    flowing.set(
      [arrival[cell], along[cell], wayX[cell], wayZ[cell]].map((value) =>
        DataUtils.toHalfFloat(value),
      ),
      cell * CHANNELS,
    );
    channels.set(
      [first[cell], turned[cell], streams[cell], open[cell]].map((value) => value * BYTE),
      cell * CHANNELS,
    );
  }
  const made = [
    new DataTexture(flowing, columns, rows, RGBAFormat, HalfFloatType),
    new DataTexture(channels, columns, rows, RGBAFormat),
  ] as const;
  made.forEach((texture) => {
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
  });
  return made;
}

export interface Ground extends SceneUnit {
  readonly root: Group;
}

function seenHeat(phase: PhaseId, heat: number): number {
  return phase === 'fountain' ? heat : smoothstep(heat, DULL_HEAT, 1);
}

export function* buildGround(context: PartContext, terrain: Terrain): Steps<Ground> {
  const { tracker, air, quality } = context;
  const grid = landGrid(GRIDS[quality]);
  tracker.track(grid.geometry);
  yield;
  const [flow, channels] = flowTextures(yield* flowMap(terrain.groundAt));
  yield;
  const { west, north, width, depth } = FLOW_BOX;
  const uFloor = { value: new Vector4() };
  const uVents = { value: VENT_IDS.map((vent) => new Vector4(VENTS[vent][0], VENTS[vent][2])) };
  const uShare = { value: 0 };
  const uEmbers = { value: 0 };
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    {
      uFlow: { value: tracker.track(flow) },
      uChannels: { value: tracker.track(channels) },
      uFlowBox: { value: new Vector4(west, north, 1 / width, 1 / depth) },
      uFloor,
      uVents,
      uEmbers,
    },
    {
      vertexShader: GROUND_VERTEX,
      fragmentShader: GROUND_FRAGMENT,
      alphaToCoverage: quality !== 'software',
    },
  );
  const root = namedGroup('ground');
  const land = unpicked(new Mesh(grid.geometry, material));
  land.name = 'land';
  const south = tracker.track(grid.geometry.clone()) as BufferGeometry;
  south.setDrawRange(grid.northOnly, grid.block - grid.northOnly);
  const glass = unpicked(
    new Mesh(
      south,
      shaded(
        context,
        UNDIMMED_GROUP,
        { uShare },
        {
          vertexShader: GLASS_VERTEX,
          fragmentShader: GLASS_FRAGMENT,
          transparent: true,
          depthWrite: false,
          side: FrontSide,
        },
      ),
    ),
  );
  glass.name = 'glass';
  glass.renderOrder = LAYERS.glass;
  const collar = unpicked(new Mesh(tracker.track(collarGrid(COLLAR_STEP[quality])), material));
  collar.name = 'collar';
  root.add(land, collar, glass);
  let needsGlass = false;
  const place = () => {
    const { uCut, uPlain } = air.uniforms;
    const whole = uPlain.value > 0;
    const { index } = grid.geometry;
    grid.geometry.setDrawRange(
      0,
      whole ? (index?.count ?? 0) : uCut.value > 0 ? grid.block : grid.northOnly,
    );
    uShare.value = needsGlass ? air.cut : 0;
    glass.visible = uShare.value > 0;
  };
  return {
    root,
    setState({ floor, vents, view, phase }: AssemblyState) {
      const { covered, heat, age, channel } = floor;
      const seen = seenHeat(phase, heat);
      uFloor.value.set(covered, seen, age, channel);
      uEmbers.value = phase === 'fountain' ? 0 : heat * (1 - seen);
      VENT_IDS.forEach((vent, index) => {
        const { fountainM, domeM, spill, glow } = vents[vent];
        const at = uVents.value[index];
        at.z = Math.max(
          Math.min(1, fountainM / HOT_FOUNTAIN_M),
          Math.min(1, domeM / DOME_M) * 0.8,
          glow * 0.35,
        );
        at.w = Math.max(spill, Math.min(1, toUnits(fountainM) * 2));
      });
      needsGlass = view === 'downwindSw' || view === 'downwindNe';
      place();
    },
    update() {
      place();
      return false;
    },
  };
}
