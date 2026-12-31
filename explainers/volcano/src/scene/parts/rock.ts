import {
  BoxGeometry,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RedFormat,
  Vector2,
  Vector4,
} from 'three';
import { lerp } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../ids';
import { BLOCK, heightOfElevation } from '../../model';
import { PIT_PROFILE } from '../geometry/pitProfile';
import { BLOCK_VERTEX, ROCK_FRAGMENT } from '../shaders/rockShader';
import { shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';

const TOP = 4;
const RISE = { slow: 0.05, fast: 3.2 } as const;
const LAYERS_DEEP = { software: 2, small: 3, full: 5 } as const;

function pitLine(): DataTexture {
  const heights = Uint16Array.from(PIT_PROFILE.elevationsM, (elevation) =>
    DataUtils.toHalfFloat(heightOfElevation(elevation)),
  );
  const line = new DataTexture(heights, heights.length, 1, RedFormat, HalfFloatType);
  line.minFilter = LinearFilter;
  line.magFilter = LinearFilter;
  line.needsUpdate = true;
  return line;
}

export interface Rock extends SceneUnit {
  readonly mesh: Mesh;
}

export function buildRock(context: PartContext): Rock {
  const { tracker, air, quality } = context;
  const { west, east, north, bottom } = BLOCK;
  const uFill = { value: 0 };
  const uRising = { value: 0 };
  const uRun = { value: 0 };
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    {
      uFill,
      uRising,
      uRun,
      uPit: { value: tracker.track(pitLine()) },
      uBlock: { value: new Vector4(west, east, north, 0) },
      uUp: { value: new Vector2(bottom, TOP) },
    },
    {
      vertexShader: BLOCK_VERTEX,
      fragmentShader: ROCK_FRAGMENT,
      alphaToCoverage: quality !== 'software',
      defines: { LAYERS: LAYERS_DEEP[quality] },
    },
  );
  const mesh = unpicked(new Mesh(tracker.track(new BoxGeometry()), material));
  mesh.name = 'rock';
  const place = () => {
    mesh.visible = air.cut > 0;
  };
  return {
    mesh,
    setState({ fill, rising }: AssemblyState) {
      uFill.value = fill;
      uRising.value = rising;
      place();
    },
    update(deltaSeconds) {
      uRun.value += deltaSeconds * lerp(RISE.slow, RISE.fast, uRising.value ** 2);
      place();
      return false;
    },
  };
}
