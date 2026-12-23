import { Color, ConeGeometry, CylinderGeometry, MeshBasicMaterial, Object3D } from 'three';
import { registered } from '@core/scene/meshes';
import type { RunReading } from '../../../ids';
import { FACE_AREA_M2 } from '../../../model/constants';
import { earthKpa } from '../../../model/pressure';
import { THEME } from '../../../theme';
import { instancedOf, namedGroup } from '../context';
import type { PartContext } from '../context';
import { R_IN } from './segments';

const M_PER_MN = 0.1;
const HEAD = 0.7;
const FACE_GAP = 0.15;
const TOTAL = 22;
const ARROWS = [
  [THEME.support, 4, 75, -30, 2.6],
  [THEME.waterForce, 4, 60, -45, 5],
  [THEME.earthForce, 3, 85, 5, 6.6],
  [THEME.friction, 3, 80, 0, 7.95],
  [THEME.jackForce, 8, 112.5, 427.5, R_IN - 0.35],
] as const;

export function buildForces(context: PartContext) {
  const material = registered(context, 'forceArrows', new MeshBasicMaterial({ toneMapped: false }));
  const [shafts, heads] = [
    new CylinderGeometry(0.1, 0.1, 1, 8).translate(0, 0.5, 0),
    new ConeGeometry(0.28, HEAD, 12).translate(0, -HEAD / 2, 0),
  ].map((geometry) => instancedOf(context, geometry.rotateX(Math.PI / 2), material, TOTAL));
  const anchor = new Object3D();
  anchor.position.set(0.67, 2.51, 2.5);
  const root = namedGroup('forceArrows', shafts, heads, anchor);
  const dummy = new Object3D();
  const colour = new Color(1, 1, 1);
  [shafts, heads].forEach((mesh) => {
    for (let slot = 0; slot < TOTAL; slot += 1) mesh.setColorAt(slot, colour);
  });
  const set = (mesh: typeof shafts, slot: number, z: number, scale: number) => {
    dummy.position.z = z;
    dummy.scale.z = scale;
    dummy.updateMatrix();
    mesh.setMatrixAt(slot, dummy.matrix);
    mesh.setColorAt(slot, colour);
  };
  return {
    root,
    anchor,
    setState(run: RunReading, visible: boolean, ringFrontZ: number) {
      root.visible = visible;
      if (!visible) return;
      const toMn = (kpa: number) => (kpa * FACE_AREA_M2) / 1000;
      const { faceKpa, waterKpa } = run.pressure;
      const values = [
        toMn(faceKpa),
        toMn(waterKpa),
        faceKpa > 0 ? toMn(earthKpa(run.distance, run.faceSoil)) : 0,
        run.thrust.frictionMn,
        run.thrust.totalMn,
      ];
      let slot = 0;
      ARROWS.forEach(([hex, count, from, to, r], k) => {
        if (values[k] <= 0.05) return;
        const length = Math.min(9, Math.max(0.7, (values[k] / count) * M_PER_MN));
        const z = [FACE_GAP, FACE_GAP + length, FACE_GAP + length, -2.5, ringFrontZ + 0.2][k];
        const dir = k ? -1 : 1;
        colour.set(hex);
        for (let i = 0; i < count; i += 1) {
          const deg = ((from + ((to - from) * i) / (count - 1)) * Math.PI) / 180;
          dummy.position.set(Math.cos(deg) * r, Math.sin(deg) * r, 0);
          dummy.rotation.set(k ? Math.PI : 0, 0, 0);
          set(shafts, slot, z, length - HEAD);
          set(heads, slot, z + dir * length, 1);
          slot += 1;
        }
      });
      [shafts, heads].forEach((mesh) => {
        mesh.count = slot;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      });
    },
  };
}
