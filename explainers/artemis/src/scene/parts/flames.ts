import { BufferAttribute, Color, Mesh, Vector3 } from 'three';
import type { Group } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../ids';
import { MODULE, UPPER } from '../../model/scale';
import { FIRE } from '../../theme';
import { LAYERS } from '../constants';
import { joined, lathe } from '../geometry/solids';
import { FLAME_FRAGMENT, FLAME_VERTEX } from '../shaders/flame';
import { COVERING, level, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';

const ROWS = 14;
const FLAMES = {
  upper: {
    at: UPPER.span[0],
    size: [1, 3.4, 13],
    outer: FIRE.hydrogen,
    inner: '#e8efff',
  },
  orion: {
    at: MODULE.engine[0],
    size: [0.5, 1.9, 6.5],
    outer: '#ff9a5c',
    inner: '#ffe9d2',
  },
} as const;

function flameGeometry() {
  const profile = Array.from({ length: ROWS + 1 }, (_, row) => [row / ROWS - 1, 1] as const);
  const shells = [0, 1].map((core) => {
    const shell = lathe(profile, { segments: 40 });
    const { count } = shell.getAttribute('position');
    return shell.setAttribute('aCore', new BufferAttribute(new Float32Array(count).fill(core), 1));
  });
  return joined(shells);
}

export function buildFlames(context: PartContext, axis: Group): SceneUnit {
  const uSize = { value: new Vector3(1, 1, 1) };
  const uOuter = { value: new Color() };
  const uInner = { value: new Color() };
  const uPower = level(0);
  const mesh = unpicked(
    new Mesh(
      context.tracker.track(flameGeometry()),
      shaded(
        context,
        UNDIMMED_GROUP,
        { uSize, uOuter, uInner, uPower },
        { vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT, ...COVERING },
      ),
    ),
  );
  mesh.name = 'flames';
  mesh.renderOrder = LAYERS.plume;
  axis.add(mesh);
  return {
    setState({ fire }: AssemblyState) {
      const burning = fire.upper > 0 ? 'upper' : 'orion';
      const { at, size, outer, inner } = FLAMES[burning];
      uPower.value = fire[burning];
      mesh.visible = uPower.value > 0;
      mesh.position.y = at;
      uSize.value.fromArray(size);
      uOuter.value.set(outer);
      uInner.value.set(inner);
    },
  };
}
