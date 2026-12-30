import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  NoBlending,
  RGBAFormat,
  RepeatWrapping,
  Scene,
  WebGLRenderTarget,
} from 'three';
import type { MagnificationTextureFilter } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { Compile, MapRenderer } from '../../worlds';
import { SKY_MAP } from '../constants';
import { AROUND_FRAGMENT, COVER_VERTEX, SKY_MAP_FRAGMENT } from '../shaders/skyMap';
import { shaded } from './context';
import type { GroundContext } from './context';

const SIDES_OF_A_CUBE = 6;
const AXES = 3;
const COVERING_TRIANGLE = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

export function coveringTriangle(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(COVERING_TRIANGLE, AXES));
  return geometry;
}

export interface SkyMaps {
  spoil(): void;
  draw(): void;
  warmUp(compile: Compile): void;
}

function picture(
  width: number,
  height: number,
  filter: MagnificationTextureFilter,
): WebGLRenderTarget {
  const target = new WebGLRenderTarget(width, height, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: filter,
    magFilter: filter,
    depthBuffer: false,
    generateMipmaps: false,
  });
  target.texture.wrapS = RepeatWrapping;
  return target;
}

export function buildSkyMaps(context: GroundContext, renderer: MapRenderer): SkyMaps {
  const { tracker, uniforms, software } = context;
  const { columns, sky, near, steps } = software ? SKY_MAP.software : SKY_MAP.full;
  const whole = tracker.track(picture(columns, sky + near, LinearFilter));
  const around = tracker.track(picture(SIDES_OF_A_CUBE, 1, NearestFilter));
  uniforms.uSkyRows.value.set(columns, sky, near, sky + near);
  uniforms.uSky.value = whole.texture;
  uniforms.uAround.value = around.texture;
  const geometry = tracker.track(coveringTriangle());
  const camera = new Camera();
  const passes = [
    { into: whole, fragmentShader: SKY_MAP_FRAGMENT, defines: { STEPS: steps } },
    { into: around, fragmentShader: AROUND_FRAGMENT },
  ].map(({ into, ...shading }) => {
    const material = shaded(context, UNDIMMED_GROUP, {
      ...shading,
      vertexShader: COVER_VERTEX,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    const scene = new Scene();
    scene.add(mesh);
    return { into, mesh, scene };
  });
  const intoEach = (run: (pass: (typeof passes)[number]) => void) => {
    const before = renderer.getRenderTarget();
    passes.forEach((pass) => {
      renderer.setRenderTarget(pass.into);
      run(pass);
    });
    renderer.setRenderTarget(before);
  };
  let spoiled = true;
  return {
    spoil() {
      spoiled = true;
    },
    draw() {
      if (!spoiled) return;
      spoiled = false;
      intoEach(({ scene }) => renderer.render(scene, camera));
    },
    warmUp(compile) {
      intoEach(({ mesh }) => compile(mesh));
    },
  };
}
