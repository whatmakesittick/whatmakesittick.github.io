import { DirectionalLight, PerspectiveCamera, Scene, Vector3 } from 'three';
import { vi } from 'vitest';
import type { CameraPose } from '@core/scene/frameBox';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, PresetId } from '../ids';
import { createAssemblyState, createStationStore } from '../state';
import type { AssemblyResources } from './assembly';
import type { StationControllerDependencies } from './controller';
import type { PartContext, SceneGroup } from './parts/context';
import { createSpaceUniforms } from './parts/space';

export function partContext(): PartContext {
  return {
    materials: new MaterialLibrary<SceneGroup>(),
    tracker: new ResourceTracker(),
    space: createSpaceUniforms(),
    textures: new Map(),
    software: true,
    refreshShadows: vi.fn(),
  };
}

export function assemblyResources(): AssemblyResources {
  return {
    materials: new MaterialLibrary<SceneGroup>(),
    sun: new DirectionalLight(),
    renderer: {
      shadowMap: {},
      toneMappingExposure: 1,
    } as unknown as AssemblyResources['renderer'],
    camera: new PerspectiveCamera(),
    software: true,
    invalidate: vi.fn(),
  };
}

export function assemblyStateAt(preset: PresetId, phase: number): AssemblyState {
  const store = createStationStore();
  store.getState().applyPreset(preset);
  store.getState().setPhase(phase);
  return createAssemblyState(store.getState());
}

export function fakeShell(quality: { software: boolean }) {
  const camera = new PerspectiveCamera();
  camera.position.set(0, 1, 10);
  let grab = (): void => {};
  const controls = {
    target: new Vector3(),
    addEventListener: (_: string, listener: () => void) => {
      grab = listener;
    },
    removeEventListener: () => {},
  };
  const jumpTo = vi.fn(({ position, target }: CameraPose) => {
    camera.position.copy(position);
    controls.target.copy(target);
  });
  const rig = {
    camera,
    controls,
    jumpTo,
    setBounds: vi.fn(),
    framing: () => ({ vertical: 0.29, horizontal: 0.255 }),
  };
  const labels = { attach: vi.fn() };
  const { materials, sun, renderer, invalidate } = assemblyResources();
  const compileAsync = vi.fn(() => Promise.resolve());
  const shell = {
    scene: new Scene(),
    materials,
    labels,
    rig,
    lighting: { key: sun },
    viewport: { quality, renderer: { ...renderer, compileAsync } },
    invalidate,
  };
  return {
    shell: shell as unknown as StationControllerDependencies,
    scene: shell.scene,
    labels,
    camera,
    compileAsync,
    distance: () => camera.position.distanceTo(controls.target),
    grab: () => grab(),
  };
}
