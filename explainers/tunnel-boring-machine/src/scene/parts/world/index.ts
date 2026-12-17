import { Object3D, ShapeGeometry, Vector3 } from 'three';
import type { InstancedMesh, Mesh } from 'three';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { CUT_IDS } from '../../../ids';
import type { AssemblyState, CutId, PartId, RunReading } from '../../../ids';
import { RING } from '../../../model/constants';
import { CUT, RIVER_SHAFT, SHAFT, SHAFT_GROUND_Y, WORLD_EXTENT } from '../../../model/layout';
import { SURFACE, surfaceAt } from '../../../model/route';
import { travelAt } from '../../../model/timeline';
import { SOIL_COLORS } from '../../../theme';
import { instancedOf, materialOf, meshOf, namedGroup } from '../context';
import type { PartContext, SceneUnit, ViewInfo } from '../context';
import { placeWorld } from '../frame';
import { WORLD_FINISH } from './finishes';
import {
  SHIP,
  placeTown,
  riverShaftGeometry,
  shipGeometry,
  townBlocks,
  townGeometry,
} from './props';
import type { Block } from './props';
import { groundPatch, groundUniforms, noiseTexture } from './shader';
import { bindSheet, lift } from './sheet';
import type { Levels, Lifted } from './sheet';
import { BORE, HOLLOW_X, chunkCap, groundSheet, samples, topSheet, waterSheet } from './solids';

interface Layer {
  readonly lifted: Lifted;
  readonly mesh: Mesh;
}

const CUT_CODE: Readonly<Record<CutId, number>> = { none: 0, section: 1, face: 2 };
const BLOCK = WORLD_EXTENT.ahead;
const NO_HIDE = 1e6;
const PIT_END = SHAFT.length + SHAFT.wallThickness;
const CAP_GAP = 0.01;
const DRY_DROP = 1.5;
const HOLLOW = { depth: 2, half: 3 } as const;
const STREAK = { from: 3, to: 8, probe: 0.05 } as const;
const MOVE_EPSILON = 0.01;
const ANCHOR = { z: -24, share: 0.45, riverBack: 60, riverSide: -4 } as const;
const NOISE_SEED = 11;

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
  const zs = samples();
  const index = new Map(zs.map((z, i) => [z, i]));
  const levels: Levels = {
    top: new Float32Array(zs.length),
    water: new Float32Array(zs.length),
    hollow: new Float32Array(zs.length),
  };
  const material = {
    cut: groundPatch(materialOf(context, 'ground', WORLD_FINISH.cut), uniforms, 'CUT'),
    surface: groundPatch(materialOf(context, 'ground', WORLD_FINISH.surface), uniforms, 'SURFACE'),
    water: groundPatch(materialOf(context, 'river', WORLD_FINISH.water), uniforms, 'WATER'),
    shaft: groundPatch(materialOf(context, 'ground', WORLD_FINISH.shaft), uniforms, 'RSHAFT'),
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
  const cap = meshOf(context, new ShapeGeometry(chunkCap(SHAFT_GROUND_Y)), material.cut);
  const groundWorld = namedGroup('groundWorld');
  const riverWorld = namedGroup('riverWorld');
  const riverShaft = meshOf(context, riverShaftGeometry(), material.shaft);
  const ship = meshOf(context, shipGeometry(), materialOf(context, 'river', WORLD_FINISH.ship));
  ship.position.set(SHIP.x, 0, SHIP.z);
  const town: InstancedMesh = instancedOf(
    context,
    townGeometry(),
    materialOf(context, 'ground', WORLD_FINISH.town),
    64,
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

  const setHide = (hide: boolean, distance: number) => {
    hidden = hide;
    uniforms.uRun.value.w = hide ? distance + PIT_END : NO_HIDE;
    cap.visible = hide;
    cap.position.z = distance + PIT_END - CAP_GAP;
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
      uniforms.uSoil.value.set(SOIL_COLORS[state.soil]);
      CUT_IDS.forEach((id) => layers[id].forEach(({ mesh }) => (mesh.visible = id === cut)));
      const moved = Math.abs(run.distance - lifted.distance) > MOVE_EPSILON;
      if (moved || lifted.inflow !== run.response.inflow || lifted.cut !== cut) {
        fillLevels(levels, zs, run);
        layers[cut].forEach((layer) => lift(layer.lifted, levels));
        lifted = { distance: run.distance, inflow: run.response.inflow, cut };
      }
      const bed = surfaceAt(run.distance - HOLLOW_X).groundY - run.axisY;
      uniforms.uFace.value.set(run.response.inflow, run.response.blowout, bed, CUT_CODE[cut]);
      setHide(hidden && cut === 'none', run.distance);
      placeWorld(groundWorld, run);
      placeWorld(riverWorld, run);
      riverShaft.visible =
        Math.abs(run.distance - RIVER_SHAFT.distance) < BLOCK - RIVER_SHAFT.diameter;
      const shipZ = SHIP.z - run.travel;
      ship.visible =
        Math.abs(shipZ) < BLOCK - SHIP.half && !(cut === 'face' && shipZ + SHIP.half > CUT.faceZ);
      const key = `${cut}:${Math.round(run.travel)}`;
      if (key !== townKey) {
        townKey = key;
        placeTown(town, blocks, (block) => {
          const z = block.z - run.travel;
          if (cut === 'face' || (cut === 'section' && block.x > 0)) return false;
          return Math.abs(z) + block.reach < BLOCK;
        });
      }
      placeAnchors(groundAnchor, riverAnchor, run);
    },
    update(_delta: number, view: ViewInfo) {
      if (!current || current.cut !== 'none') return false;
      root.worldToLocal(camera.copy(view.camera));
      const beyond = camera.z > current.run.distance + PIT_END && camera.y < SHAFT_GROUND_Y;
      setHide(beyond, current.run.distance);
      return false;
    },
  };
}
