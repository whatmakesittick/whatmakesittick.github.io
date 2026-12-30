import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { FULL_TURN } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../ids';
import { PAD_FOCUS } from '../../model/scale';
import { LAYERS } from '../constants';
import { PATCH_FRAGMENT, PATCH_REACH, PATCH_VERTEX } from '../shaders/patchShader';
import { level, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';

const GRID = { rings: 84, spokes: 144, inner: 0.7 } as const;
const AXES = 3;
const SEEN_BELOW_KM = 1.5;

function polarGrid(): BufferGeometry {
  const { rings, spokes, inner } = GRID;
  const places: number[] = [0, 0, 0];
  const index: number[] = [];
  for (let ring = 0; ring < rings; ring += 1) {
    const radius = inner * (PATCH_REACH / inner) ** (ring / (rings - 1));
    for (let spoke = 0; spoke < spokes; spoke += 1) {
      const turn = (FULL_TURN * (spoke + (ring % 2) / 2)) / spokes;
      places.push(Math.cos(turn) * radius, 0, Math.sin(turn) * radius);
      const [here, next] = [1 + ring * spokes + spoke, 1 + ring * spokes + ((spoke + 1) % spokes)];
      if (ring === 0) index.push(0, next, here);
      else index.push(here, here - spokes, next, next, here - spokes, next - spokes);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), AXES));
  geometry.setIndex(index);
  return geometry;
}

export interface Sea extends SceneUnit {
  readonly mesh: Mesh;
}

export function buildSea(context: PartContext): Sea {
  const uSplash = level(0);
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uSplash },
    {
      vertexShader: PATCH_VERTEX,
      fragmentShader: PATCH_FRAGMENT,
      transparent: true,
      side: 2,
    },
  );
  const mesh = unpicked(new Mesh(context.tracker.track(polarGrid()), material));
  mesh.name = 'sea';
  mesh.renderOrder = LAYERS.sea;
  return {
    mesh,
    setState({ map, place, pose, pad, chutes }: AssemblyState) {
      mesh.visible = map === null && pose.focus !== PAD_FOCUS && place.heightKm < SEEN_BELOW_KM;
      mesh.position.y = pad.groundY;
      uSplash.value = chutes.slack;
    },
  };
}
