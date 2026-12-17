import { Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId } from '../../../ids';
import { CUT, PORTAL } from '../../../model/layout';
import { namedGroup } from '../context';
import type { PartContext, SceneUnit, ViewInfo } from '../context';
import { placePortal } from '../frame';
import { clodsOf } from './clods';
import { buildCloud } from './cloud';
import { buildDebris } from './debris';
import { buildDust } from './dust';
import { shaftMaterials } from './finishes';
import { buildPeople } from './people';
import { HALF, LENGTH, OPENING, Pieces, TOP, WALL, shellPieces } from './pieces';
import { plugCells, plugMesh } from './plug';
import { sitePieces } from './site';
import { wallStructure } from './walls';

const SHOW_WITHIN_M = 400;
const FACE_PORTAL_CLEAR_M = PORTAL.flangeProud + 0.1;

function anchorAt(parent: Object3D, x: number, y: number, z: number): Object3D {
  const anchor = new Object3D();
  anchor.position.set(x, y, z);
  parent.add(anchor);
  return anchor;
}

export function* buildShaft(context: PartContext): Steps<SceneUnit> {
  const materials = shaftMaterials(context);
  yield;
  const pieces = new Pieces();
  shellPieces(pieces, materials);
  wallStructure(pieces, materials);
  yield;
  sitePieces(pieces, materials);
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
  const dust = buildDust(context, cells, clods);
  const cloud = buildCloud(context, clods);
  const effects = namedGroup('breakthrough', debris.root, dust.points, cloud.mesh);
  portal.add(plugs.whole.mesh, plugs.section.mesh, effects);
  yield;
  const people = buildPeople(context, materials.person);
  const anchors = new Map<PartId, Object3D>([
    ['portal', anchorAt(portal, 0, OPENING + 0.25, PORTAL.flangeProud)],
    ['shaft', anchorAt(portal, -HALF, 6, LENGTH / 2)],
  ]);
  const root = namedGroup('shaft', portal, people.root);
  let current: AssemblyState | null = null;
  let farHidden = false;

  function showZones(state: AssemblyState): void {
    const variant = state.cut === 'none' ? 'whole' : 'section';
    const limit = CUT.faceZ - state.run.distance;
    const shell = Math.min(1, Math.max(0, (limit + WALL) / (LENGTH + 2 * WALL)));
    zones.forEach(({ mesh, zone, variant: own }) => {
      const face = zone === 'shell' ? shell > 0 : zone === 'portal' && limit > FACE_PORTAL_CLEAR_M;
      const open = state.cut === 'face' ? face : zone !== 'far' || !farHidden;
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
      const shown = state.run.distance <= SHOW_WITHIN_M;
      portal.visible = shown;
      people.update(state, shown && state.cut !== 'face');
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
      dust.update(state);
      cloud.update(state);
    },
    update(_delta: number, view: ViewInfo) {
      people.scaleGlow(view.cameraDistance);
      if (!current) return false;
      const behind = view.camera.z - current.run.distance > LENGTH && view.camera.y < TOP;
      if (behind !== farHidden) {
        farHidden = behind;
        showZones(current);
      }
      return false;
    },
  };
}
