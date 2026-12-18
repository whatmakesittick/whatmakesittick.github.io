import type { Object3D } from 'three';
import { anchorAt } from '@core/scene/parts';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId } from '../../../ids';
import { CUT, PORTAL } from '../../../model/layout';
import { namedGroup } from '../context';
import type { PartContext, SceneUnit, ViewInfo } from '../context';
import { placePortal } from '../frame';
import { SUN_DIRECTION } from '../lights';
import { setPitSun } from '../lights/pitSun';
import { clodsOf } from './clods';
import { buildDebris } from './debris';
import { shaftMaterials } from './finishes';
import { buildParticles } from './particles';
import { buildPeople } from './people';
import { HALF, LENGTH, OPENING, Pieces, WALL, shellPieces } from './pieces';
import { plugCells, plugMesh } from './plug';
import { sitePieces } from './site';
import { buildSky } from './sky';
import { STRETCH_END, stretchPieces } from './stretch';
import { wallStructure } from './walls';

export const SHAFT_SHOWN_M = 400;
const FACE_PORTAL_CLEAR_M = PORTAL.flangeProud + 0.1;

export function* buildShaft(context: PartContext): Steps<SceneUnit> {
  const materials = shaftMaterials(context);
  yield;
  const pieces = new Pieces();
  yield* shellPieces(pieces, materials);
  wallStructure(pieces, materials);
  yield;
  sitePieces(pieces, materials);
  yield;
  yield* stretchPieces(pieces, materials);
  yield;
  const portal = namedGroup('shaftPortal');
  const zones = pieces.build(context, portal);
  yield;
  const cells = plugCells();
  const plugs = {
    whole: plugMesh(context, materials.plug, cells, false),
    section: plugMesh(context, materials.plug, cells, true),
  };
  yield;
  const clods = clodsOf(cells);
  const debris = buildDebris(context, materials, clods);
  yield;
  const particles = buildParticles(context, cells, clods);
  const effects = namedGroup('breakthrough', debris.root, particles.mesh);
  const sky = buildSky(context);
  sky.aim(SUN_DIRECTION);
  portal.add(plugs.whole.mesh, plugs.section.mesh, effects, sky.mesh);
  yield;
  const people = buildPeople(context, materials.person);
  const anchors = new Map<PartId, Object3D>([
    ['portal', anchorAt(portal, 0, OPENING + 0.25, PORTAL.flangeProud)],
    ['shaft', anchorAt(portal, -HALF, 6, LENGTH / 2)],
  ]);
  const root = namedGroup('shaft', portal, people.root);
  let current: AssemblyState | null = null;
  let stretched = false;

  function showZones(state: AssemblyState): void {
    const pit = stretched && state.cut === 'none';
    setPitSun(state.run.distance, pit ? STRETCH_END : LENGTH, state.cut === 'none');
    const variant = state.cut === 'none' ? 'whole' : 'section';
    const limit = CUT.faceZ - state.run.distance;
    const shell = Math.min(1, Math.max(0, (limit + WALL) / (LENGTH + 2 * WALL)));
    zones.forEach(({ mesh, zone, variant: own }) => {
      const face = zone === 'shell' ? shell > 0 : zone === 'portal' && limit > FACE_PORTAL_CLEAR_M;
      const open = state.cut === 'face' ? face : zone === 'stretch' ? pit : zone !== 'far' || !pit;
      mesh.visible = own === variant && open;
      const k = state.cut === 'face' && zone === 'shell' ? Math.max(shell, 1e-3) : 1;
      mesh.scale.z = k;
      mesh.position.z = WALL * (k - 1);
    });
  }

  return {
    root,
    anchors,
    setState(state: AssemblyState) {
      current = state;
      placePortal(portal, state.run);
      const shown = state.run.distance <= SHAFT_SHOWN_M;
      portal.visible = shown;
      people.update(state, shown && state.cut !== 'face', stretched);
      sky.mesh.visible = shown && state.cut === 'none';
      if (!shown) return;
      showZones(state);
      const live = state.cut !== 'face';
      effects.visible = live;
      const plug = state.cut === 'none' ? plugs.whole : plugs.section;
      plugs.whole.mesh.visible = live && plug === plugs.whole;
      plugs.section.mesh.visible = live && plug === plugs.section;
      if (!live) return;
      plug.update(state);
      debris.update(state);
      particles.update(state);
    },
    update(_delta: number, view: ViewInfo) {
      people.scaleGlow(view.cameraDistance);
      if (!current) return false;
      const behind = current.cut === 'none' && view.camera.z - current.run.distance > LENGTH;
      if (behind === stretched) return false;
      stretched = behind;
      showZones(current);
      people.update(current, current.run.distance <= SHAFT_SHOWN_M, stretched);
      context.invalidate();
      return false;
    },
  };
}
