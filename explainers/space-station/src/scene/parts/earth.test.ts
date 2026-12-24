import { DataTexture } from 'three';
import type { Mesh, ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { partContext } from '../testing';
import { buildEarth } from './earth';

const context = partContext();

describe('earth backdrop', () => {
  const { group } = runNow(buildEarth(context));
  const [dome] = group.children as Mesh<never, ShaderMaterial>[];

  it('is one mesh that shares the Sun of the station', () => {
    expect(group.children).toHaveLength(1);
    expect(dome.material.uniforms.uSun).toBe(context.space.uSun);
    expect(dome.material.depthWrite).toBe(false);
  });

  it('takes the cheap path in software', () => {
    expect(dome.material.defines).toHaveProperty('SOFT');
    expect(dome.material.uniforms.uField.value).toBeInstanceOf(DataTexture);
  });
});
