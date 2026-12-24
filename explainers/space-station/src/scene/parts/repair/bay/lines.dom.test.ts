import { Vector3 } from 'three';
import type { MeshStandardMaterial, Vector4 } from 'three';
import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { STRAND_STRIDE } from '../../../geometry/repair/rig';
import type { CurveLine } from '../../../geometry/repair/rig';
import { lengthOfLine, lineBetween } from '../../../geometry/repair/softLine';
import { spot } from '../../../geometry/repair/solids';
import { partContext } from '../../../testing';
import { createRepairKit } from '../looks';
import { TETHERS, TETHER_LENGTH, createBayLines } from './lines';
import type { BayLines } from './lines';

const TETHER = lineBetween(spot([0, 0, 0]), spot([0.6, 0.2, 0]), TETHER_LENGTH);

function strandsOf({ group }: BayLines): readonly Vector4[] {
  const [mesh] = group.children;
  if (!(mesh instanceof Mesh)) throw new Error('the lines have no mesh');
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  (mesh.material as MeshStandardMaterial).onBeforeCompile(shader as never, null as never);
  return (shader.uniforms as { uStrands: { value: readonly Vector4[] } }).uStrands.value;
}

function drawnTether(lines: BayLines, index: number): CurveLine {
  const strands = strandsOf(lines);
  const start = strands.length + (index - TETHERS) * STRAND_STRIDE;
  const [from, leave, to, arrive] = strands
    .slice(start, start + STRAND_STRIDE)
    .map(({ x, y, z }) => new Vector3(x, y, z));
  return { from, leave, to, arrive };
}

describe('the tethers', () => {
  const lines = runNow(
    createBayLines(runNow(createRepairKit(partContext())), { group: 'fluidLines' }),
  );

  it('are drawn at their full length while somebody is outside', () => {
    lines.setTether(1, TETHER, true);
    expect(lengthOfLine(drawnTether(lines, 1))).toBeCloseTo(TETHER_LENGTH, 1);
  });

  it('leave no loop of rope behind when they are hidden', () => {
    lines.setTether(1, TETHER, false);
    const hidden = drawnTether(lines, 1);
    expect(lengthOfLine(hidden)).toBe(0);
    expect(hidden.leave.length()).toBe(0);
  });
});
