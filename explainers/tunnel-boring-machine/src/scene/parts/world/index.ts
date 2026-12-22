import { Object3D, ShapeGeometry, Vector3 } from 'three';
import type { InstancedMesh, Mesh } from 'three';
import { smoothstep } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import { meshOf } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { CUT_IDS } from '../../../ids';
import type { AssemblyState, CutId, PartId, RunReading } from '../../../ids';
import { RING } from '../../../model/constants';
import {
  CUT,
  RIVER_SHAFT,
  SHAFT,
  SHAFT_AXIS_Y,
  SHAFT_GROUND_Y,
  WORLD_EXTENT,
} from '../../../model/layout';
import { SURFACE, surfaceAt } from '../../../model/route';
import { travelAt } from '../../../model/timeline';
import { instancedOf, materialOf, namedGroup } from '../context';
import type { PartContext, SceneUnit, ViewInfo } from '../context';
import { placeWorld } from '../frame';
import { GROUND_LOOK, SOIL_GRAIN, WORLD_FINISH } from './finishes';
import {
  SHIP,
  TOWN_CAPACITY,
  placeTown,
  riverShaftGeometry,
  shipGeometry,
  townBlocks,
  townGeometry,
} from './props';
import type { Block } from './props';
import { groundPatch, groundUniforms } from './shader';
import type { Variant } from './shader';
import { bindSheet, lift } from './sheet';
import type { Levels, Lifted } from './sheet';
import { BORE, HOLLOW_X, chunkCap, groundSheet, samples, topSheet, waterSheet } from './solids';
import { grainTexture, noiseTexture } from './textures';

interface Layer {
  readonly lifted: Lifted;
  readonly mesh: Mesh;
}

const CUT_CODE: Readonly<Record<CutId, number>> = { none: 0, section: 1, face: 2 };
const BLOCK = WORLD_EXTENT.ahead;
const NO_HIDE = 1e6;
const CLIP = { z: SHAFT.length - 0.02, cap: SHAFT.length - 0.03, slack: 0.005, block: 2 } as const;
const DIAGRAM = { near: 45, far: 120 } as const;
const DRY_DROP = 1.5;
const HOLLOW = { depth: 2, half: 3 } as const;
const STREAK = { from: 3, to: 8, probe: 0.05 } as const;
const MOVE_EPSILON = 0.01;
const ANCHOR = { z: -24, share: 0.45, riverBack: 60, riverSide: -4 } as const;
const NOISE_SEED = 11;
const GRAIN_SEED = 5;

function streakAt(phase: number): number {
  const speed =
    (travelAt(phase + STREAK.probe) - travelAt(phase - STREAK.probe)) / (2 * STREAK.probe);
  return smoothstep(speed / RING.width, STREAK.from, STREAK.to);
}

function fillLevels(levels: Levels, zs: readonly number[], run: RunReading): void {
  const k = run.response.inflow;
  zs.forEach((z, i) => {
    const { groundY, waterY } = surfaceAt(run.distance - z);
    levels.top[i] = groundY - run.axisY;
    levels.water[i] = waterY === null ? levels.top[i] - DRY_DROP : waterY - run.axisY;
    const share = (z - HOLLOW_X) / (HOLLOW.half * k);
    levels.hollow[i] = k > 0 ? HOLLOW.depth * k * Math.max(0, 1 - share * share) : 0;
  });
}

function placeAnchors(ground: Object3D, river: Object3D, run: RunReading): void {
  const top = surfaceAt(run.distance - ANCHOR.z).groundY - run.axisY;
  ground.position.set(0, BORE + (top - BORE) * ANCHOR.share, ANCHOR.z);
  const z = Math.min(ANCHOR.z, run.distance - SURFACE.waterEdge - ANCHOR.riverBack);
  const surface = surfaceAt(run.distance - z);
  river.visible = surface.waterY !== null && z > -BLOCK;
  river.position.set(
    ANCHOR.riverSide,
    ((surface.waterY ?? 0) + surface.groundY) / 2 - run.axisY,
    z,
  );
}

export function* buildWorld(context: PartContext): Steps<SceneUnit> {
  const uniforms = groundUniforms();
  uniforms.uNoise.value = context.tracker.track(noiseTexture(NOISE_SEED));
  yield;
  uniforms.uGrain.value = context.tracker.track(grainTexture(GRAIN_SEED));
  const zs = samples();
  const index = new Map(zs.map((z, i) => [z, i]));
  const levels: Levels = {
    top: new Float32Array(zs.length),
    water: new Float32Array(zs.length),
    hollow: new Float32Array(zs.length),
  };
  const patch = (variant: Variant, group: 'ground' | 'river', finish: MaterialFinish) =>
    groundPatch(materialOf(context, group, finish), uniforms, variant, context.software);
  const material = {
    cut: patch('CUT', 'ground', WORLD_FINISH.cut),
    cap: patch('CAP', 'ground', WORLD_FINISH.cap),
    surface: patch('SURFACE', 'ground', WORLD_FINISH.surface),
    water: patch('WATER', 'river', WORLD_FINISH.water),
    shaft: patch('RSHAFT', 'ground', WORLD_FINISH.shaft),
  };
  const ground = namedGroup('ground');
  const river = namedGroup('river');
  const root = namedGroup('world', ground, river);
  const layers = {} as Record<CutId, Layer[]>;
  for (const cut of CUT_IDS) {
    yield;
    const sheets = [
      [groundSheet(cut, zs), material.cut, ground],
      [topSheet(cut, zs), material.surface, ground],
      [waterSheet(cut, zs), material.water, river],
    ] as const;
    layers[cut] = sheets.map(([sheet, paint, parent]) => {
      const lifted = bindSheet(sheet, index);
      const mesh = meshOf(context, lifted.geometry, paint);
      mesh.frustumCulled = false;
      parent.add(mesh);
      return { lifted, mesh };
    });
  }
  yield;
  const cap = meshOf(context, new ShapeGeometry(chunkCap(SHAFT_GROUND_Y)), material.cap);
  uniforms.uCap.value = cap.position;
  const groundWorld = namedGroup('groundWorld');
  const riverWorld = namedGroup('riverWorld');
  const riverShaft = meshOf(context, riverShaftGeometry(), material.shaft);
  const ship = meshOf(context, shipGeometry(), materialOf(context, 'river', WORLD_FINISH.ship));
  ship.position.set(SHIP.x, 0, SHIP.z);
  const town: InstancedMesh = instancedOf(
    context,
    townGeometry(),
    materialOf(context, 'ground', WORLD_FINISH.town),
    TOWN_CAPACITY,
  );
  const blocks: Block[] = townBlocks(town);
  town.frustumCulled = false;
  groundWorld.add(riverShaft, town);
  riverWorld.add(ship);
  const groundAnchor = new Object3D();
  const riverAnchor = new Object3D();
  ground.add(cap, groundWorld, groundAnchor);
  river.add(riverWorld, riverAnchor);
  const anchors = new Map<PartId, Object3D>([
    ['ground', groundAnchor],
    ['river', riverAnchor],
  ]);
  const camera = new Vector3();
  let current: AssemblyState | null = null;
  let lifted = { distance: Number.NaN, inflow: Number.NaN, cut: '' };
  let townKey = '';
  let hidden = false;

  const placeBlocks = (run: RunReading, cut: CutId) => {
    const key = `${cut}:${Math.round(run.travel)}:${hidden}`;
    if (key === townKey) return;
    townKey = key;
    const clipZ = run.distance + CLIP.cap - CLIP.block;
    placeTown(town, blocks, (block) => {
      const z = block.z - run.travel;
      if (cut === 'face' || (cut === 'section' && block.x > 0)) return false;
      if (hidden && z + block.reach > clipZ) return false;
      return Math.abs(z) + block.reach < BLOCK;
    });
  };

  const setHide = (hide: boolean, run: RunReading, cut: CutId) => {
    hidden = hide;
    const capZ = run.distance + CLIP.cap;
    uniforms.uRun.value.w = hide ? capZ + CLIP.slack : NO_HIDE;
    cap.visible = hide;
    cap.position.set(0, SHAFT_AXIS_Y - run.axisY, capZ);
    placeBlocks(run, cut);
  };

  context.invalidate();
  return {
    root,
    anchors,
    setState(state: AssemblyState) {
      current = state;
      const { run, cut } = state;
      root.visible = state.view.ground;
      uniforms.uOff.value.set(0, run.axisY, run.travel);
      uniforms.uRun.value.set(run.distance, state.phase, streakAt(state.phase), NO_HIDE);
      uniforms.uSoil.value.set(GROUND_LOOK.soil[state.soil]);
      uniforms.uLook.value.y = SOIL_GRAIN[state.soil];
      CUT_IDS.forEach((id) => layers[id].forEach(({ mesh }) => (mesh.visible = id === cut)));
      const moved = Math.abs(run.distance - lifted.distance) > MOVE_EPSILON;
      if (moved || lifted.inflow !== run.response.inflow || lifted.cut !== cut) {
        fillLevels(levels, zs, run);
        layers[cut].forEach((layer) => lift(layer.lifted, levels));
        lifted = { distance: run.distance, inflow: run.response.inflow, cut };
      }
      const bed = surfaceAt(run.distance - HOLLOW_X).groundY - run.axisY;
      uniforms.uFace.value.set(run.response.inflow, run.response.blowout, bed, CUT_CODE[cut]);
      setHide(hidden && cut === 'none', run, cut);
      placeWorld(groundWorld, run);
      placeWorld(riverWorld, run);
      riverShaft.visible =
        Math.abs(run.distance - RIVER_SHAFT.distance) < BLOCK - RIVER_SHAFT.diameter;
      const shipZ = SHIP.z - run.travel;
      ship.visible =
        Math.abs(shipZ) < BLOCK - SHIP.half && !(cut === 'face' && shipZ + SHIP.half > CUT.faceZ);
      placeAnchors(groundAnchor, riverAnchor, run);
    },
    update(_delta: number, view: ViewInfo) {
      uniforms.uLook.value.x = smoothstep(view.cameraDistance, DIAGRAM.near, DIAGRAM.far);
      if (!current) return false;
      const { run, cut } = current;
      root.worldToLocal(camera.copy(view.camera));
      const beyond = cut === 'none' && camera.z > run.distance + CLIP.z;
      if (beyond === hidden) return false;
      setHide(beyond, run, cut);
      context.invalidate();
      return false;
    },
  };
}
