import { ConeGeometry, CylinderGeometry, MeshBasicMaterial } from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { registered, meshOf } from '@core/scene/meshes';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { ARMS, CATCH } from '../../../model/layout';
import { THEME } from '../../../theme';
import { merged } from '../context';
import type { PartContext } from '../context';
import { Members, unitBox } from './members';
import type { Rig } from './rig';
import { inject } from '../inject';

const DASH = { length: 1.1, gap: 0.8, size: 0.24, lift: 0.6 } as const;
const ARROW = { radius: 0.07, head: 0.7, headRadius: 0.22, segments: 10 } as const;
const PUSH = { length: 2.6, x: ARMS.length - 1.3, y: 0.3, from: ARMS.width / 2 + 0.2 } as const;
const TRAVEL = { x: -15.4, z: 0, radius: 0.28, head: 2, headRadius: 0.9 } as const;
const ARCS_HIDDEN_WITHIN_M = 60;

function hideNear(shader: { vertexShader: string }): void {
  shader.vertexShader = inject(
    shader.vertexShader,
    '#include <project_vertex>',
    `if (distance(cameraPosition, (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz) < ${ARCS_HIDDEN_WITHIN_M.toFixed(1)}) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`,
  );
}

function arrow(length: number, radius: number, head: number, headRadius: number, both = false) {
  const parts: BufferGeometry[] = [
    new CylinderGeometry(radius, radius, length, ARROW.segments).translate(0, length / 2, 0),
    new ConeGeometry(headRadius, head, ARROW.segments).translate(0, length + head / 2, 0),
  ];
  if (both)
    parts.push(
      new ConeGeometry(headRadius, head, ARROW.segments)
        .rotateX(Math.PI)
        .translate(0, -head / 2, 0),
    );
  return merged(parts);
}

function arcDashes(): Members {
  const dashes = new Members();
  const radius = ARMS.length;
  const count = Math.floor((radius * ARMS.openAngle) / (DASH.length + DASH.gap));
  [1, -1].forEach((side) => {
    for (let i = 0; i <= count; i += 1) {
      const angle = (i / count) * ARMS.openAngle;
      const centre = [
        ARMS.hingeX + radius * Math.cos(angle),
        DASH.lift,
        side * (ARMS.hingeZ + radius * Math.sin(angle)),
      ] as const;
      dashes.turned(centre, [DASH.size, DASH.size, DASH.length], -side * angle);
    }
  });
  return dashes;
}

export class Guides {
  readonly travel: Object3D;
  private readonly items: Object3D[];

  constructor(context: PartContext, rig: Rig) {
    const tone = (group: 'arms' | 'carriage') =>
      registered(context, group, new MeshBasicMaterial({ color: THEME.armForce }));
    const arms = chainShaderPatch(tone('arms'), 'hideNear', hideNear);
    const arcs = arcDashes().instanced(context, unitBox(), arms);
    rig.carriage.add(arcs);
    const pushers = rig.pivots.map((pivot, index) => {
      const side = index === 0 ? 1 : -1;
      const geometry = arrow(PUSH.length, ARROW.radius, ARROW.head, ARROW.headRadius)
        .rotateX(-side * (Math.PI / 2))
        .translate(PUSH.x, PUSH.y, -side * PUSH.from);
      const mesh = meshOf(context, geometry, arms);
      pivot.add(mesh);
      return mesh;
    });
    const span = CATCH.boosterBeamTop - CATCH.shipBeamTop - 2 * TRAVEL.head;
    const travel = arrow(span, TRAVEL.radius, TRAVEL.head, TRAVEL.headRadius, true);
    this.travel = meshOf(
      context,
      travel.translate(0, -span / 2, 0),
      chainShaderPatch(tone('carriage'), 'hideNear', hideNear),
    );
    this.travel.position.set(TRAVEL.x, CATCH.shipBeamTop + TRAVEL.head + span / 2, TRAVEL.z);
    this.items = [arcs, ...pushers, this.travel];
    this.show(false);
  }

  show(on: boolean): void {
    this.items.forEach((item) => (item.visible = on));
  }
}
