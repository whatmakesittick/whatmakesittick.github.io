import { BufferGeometry } from 'three';
import type { DataTexture, Mesh, Object3D, ShaderMaterial } from 'three';
import type { TornadoInputs } from '../../ids';
import { OPENING, REST_UNITS, assemblyStateOf } from '../../model';
import type { ThingContext } from './thing';

export function plainContext(change: Partial<ThingContext> = {}): ThingContext {
  return {
    quality: 'software',
    stillness: false,
    landAt: () => 0,
    shared: { uNoise: { value: null }, uTime: { value: 0 } },
    land: new BufferGeometry(),
    ...change,
  };
}

export function stateOf(change: Partial<TornadoInputs>) {
  const inputs = { ...OPENING, ...change };
  return assemblyStateOf(inputs, REST_UNITS[inputs.preset]);
}

export function placesOf(root: Object3D): readonly number[] {
  const house = root.getObjectByName('house') as Mesh<BufferGeometry, ShaderMaterial>;
  const { image } = house.material.uniforms.uPlaces.value as DataTexture;
  return Array.from(image.data as Float32Array);
}
