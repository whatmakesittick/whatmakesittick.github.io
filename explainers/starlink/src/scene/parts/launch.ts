import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { Group, Mesh } from 'three';
import { lerp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import { finishMesh } from '@core/scene/meshes';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { FINISHES } from '../finishes';
import { joined, rod } from '../geometry/build';
import { foldedGeometry } from '../geometry/satellite';
import type { PartContext } from './context';
import { craftMaterial } from './craft';

const COUNT = 29;
const GAP = 0.022;
const WIDEST = 1.6;
const UNITS_PER_METRE = 0.18 / 4.1;
const SEED = 29;
const DRIFT = { aside: 0.008, tilt: 0.05, sway: 0.055, turn: 0.034 } as const;
const RODS = { at: [-0.05, 0.05], reach: 0.34, off: 0.072, thick: 0.0045 } as const;
const SWING = { until: 0.22, turn: 1.5, away: 0.5 } as const;
const STAGE = { radius: 0.082, length: 0.5, falls: 1.15, turns: 0.5 } as const;
const UP = new Vector3(0, 1, 0);

interface Card {
  readonly place: number;
  readonly aside: readonly [number, number];
  readonly axis: Vector3;
  readonly tilt: number;
}

function stageGeometry() {
  const { radius, length } = STAGE;
  const top = -RODS.reach - 0.01;
  return joined([
    rod('#6d7682', [0, top, 0], [0, top - 0.035, 0], radius * 0.72, { sides: 32, tip: radius }),
    rod('#e6ebf1', [0, top - 0.035, 0], [0, top - length, 0], radius, { sides: 32 }),
    rod('#20252e', [0, top - 0.12, 0], [0, top - 0.15, 0], radius * 1.004, { sides: 32 }),
    rod('#2a2f38', [0, top - length, 0], [0, top - length - 0.16, 0], 0.02, {
      sides: 24,
      tip: radius * 0.9,
    }),
  ]);
}

export class Launch {
  readonly group: Group = namedGroup('stack');
  private readonly cards: readonly Card[];
  private readonly stack: InstancedMesh;
  private readonly rods: readonly Mesh[];
  private readonly carrier: Mesh;

  constructor(context: PartContext) {
    const random = seededRandom(SEED);
    const spread = () => random() * 2 - 1;
    this.cards = Array.from({ length: COUNT }, (_, index) => ({
      place: index - (COUNT - 1) / 2,
      aside: [spread(), spread()],
      axis: new Vector3(spread(), spread() * 0.4, spread()).normalize(),
      tilt: spread(),
    }));
    const shape = context.tracker.track(foldedGeometry());
    this.stack = new InstancedMesh(shape, craftMaterial(context, 'stack'), COUNT);
    this.stack.frustumCulled = false;
    this.rods = [-1, 1].map((side) => {
      const { at, reach, off, thick } = RODS;
      const bars = at.map((x) => rod('#c9d2dc', [x, 0, 0], [x, 2 * reach, 0], thick, { sides: 8 }));
      const braces = [0.12, 0.5, 0.92].map((share) =>
        rod('#8b95a2', [at[0], 2 * reach * share, 0], [at[1], 2 * reach * share, 0], thick * 0.8),
      );
      const mesh = finishMesh(context, joined([...bars, ...braces]), 'stack', FINISHES.engine);
      mesh.position.set(0, -reach, side * off);
      return mesh;
    });
    this.carrier = finishMesh(context, stageGeometry(), 'stack', FINISHES.hull);
    this.group.add(this.stack, ...this.rods, this.carrier);
    context.anchors.set('stack', anchorAt(this.group, 0, 0, 0));
  }

  show(spread: number, scale: number): void {
    this.group.scale.setScalar(Math.max(scale, 1e-5));
    this.spreadCards(spread);
    const swing = smoothstep(spread, 0, SWING.until);
    this.rods.forEach((mesh, index) => {
      const side = index * 2 - 1;
      mesh.visible = swing < 1;
      mesh.rotation.x = side * SWING.turn * swing;
      mesh.position.set(0, -RODS.reach - swing * 0.25, side * (RODS.off + SWING.away * swing ** 2));
      mesh.scale.setScalar(1 - smoothstep(swing, 0.75, 1));
    });
    this.carrier.position.y = -STAGE.falls * spread ** 1.4;
    this.carrier.rotation.z = STAGE.turns * spread ** 2;
  }

  private spreadCards(spread: number): void {
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const gap = GAP * lerp(1, WIDEST, spread);
    const size = new Vector3().setScalar(UNITS_PER_METRE);
    this.cards.forEach(({ place, aside: [x, z], axis, tilt }, index) => {
      const drift = DRIFT.aside * spread;
      const sway = DRIFT.sway * spread * Math.sin(place * 0.2);
      const at = new Vector3(x * drift + sway, place * gap, z * drift + sway * 0.4);
      turn.setFromAxisAngle(UP, DRIFT.turn * spread * place);
      turn.multiply(new Quaternion().setFromAxisAngle(axis, tilt * DRIFT.tilt * spread));
      this.stack.setMatrixAt(index, matrix.compose(at, turn, size));
    });
    this.stack.instanceMatrix.needsUpdate = true;
  }
}
