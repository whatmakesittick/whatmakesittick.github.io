import {
  AddEquation,
  BufferAttribute,
  Color,
  CustomBlending,
  DataTexture,
  DoubleSide,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LinearFilter,
  Matrix4,
  Mesh,
  OneFactor,
  Quaternion,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { PerspectiveCamera, Texture } from 'three';
import type { ResourceTracker } from '@core/scene/resources';
import { EARTH_KM } from '../../model';
import { RAY_CHANNELS } from './rays';
import { STRAND_FRAGMENT, STRAND_VERTEX, strandDefines } from './shaders/strand';
import { ORIGIN_KM, STRIDE } from './strands';

const CORNERS = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]);
const FACES = [0, 1, 2, 2, 1, 3];
const DEPTH_ROW = [2, 6, 10, 14] as const;

export interface StrandPass {
  readonly points: Float32Array;
  readonly rays: Uint8Array;
  readonly scene: Scene;
  readonly mesh: Mesh;
  readonly uniforms: ReturnType<typeof uniformsOf>;
  show(count: number): void;
  aim(camera: PerspectiveCamera, toEarth: Matrix4, height: number): void;
}

function uniformsOf(strands: number, columns: number, table: Texture, rays: Texture) {
  return {
    uTable: { value: table },
    uRays: { value: rays },
    uClip: { value: new Matrix4() },
    uEye: { value: new Vector3() },
    uSize: { value: new Vector2(1, 1) },
    uFocal: { value: 1 },
    uTexels: { value: columns },
    uTints: { value: new Matrix4() },
    uGlobe: { value: new Vector4() },
    uShimmer: { value: 0 },
    uLift: { value: 1 },
    uStrands: { value: Array.from({ length: strands }, () => new Vector4()) },
    uReach: { value: Array.from({ length: strands }, () => new Vector4()) },
  };
}

function strips(points: Float32Array): [InstancedBufferGeometry, InstancedInterleavedBuffer] {
  const buffer = new InstancedInterleavedBuffer(points, STRIDE, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(CORNERS, 3));
  geometry.setIndex(FACES);
  ['aFoot', 'aRise', 'aNextFoot', 'aNextRise'].forEach((name, index) =>
    geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, 4 * index)),
  );
  geometry.instanceCount = 0;
  return [geometry, buffer];
}

export function buildPass(
  tracker: ResourceTracker,
  table: Texture,
  {
    points: most,
    strands,
    columns,
    leastPx,
  }: Record<'points' | 'strands' | 'columns' | 'leastPx', number>,
): StrandPass {
  const points = new Float32Array(most * STRIDE);
  const rays = new Uint8Array(strands * columns * RAY_CHANNELS);
  const [geometry, buffer] = strips(points);
  tracker.track(geometry);
  const strip = tracker.track(new DataTexture(rays, columns, strands, RGBAFormat));
  strip.minFilter = LinearFilter;
  strip.magFilter = LinearFilter;
  const uniforms = uniformsOf(strands, columns, table, strip);
  const material = new ShaderMaterial({
    vertexShader: STRAND_VERTEX,
    fragmentShader: STRAND_FRAGMENT,
    defines: strandDefines(strands, leastPx),
    uniforms,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  const mesh = new Mesh(geometry, tracker.track(material));
  mesh.frustumCulled = false;
  const scene = new Scene().add(mesh);
  scene.background = new Color(0, 0, 0);
  const [place, scale, spin] = [new Vector3(), new Vector3(), new Quaternion()];
  const [turn, look] = [new Matrix4(), new Matrix4()];
  return {
    points,
    rays,
    scene,
    mesh,
    uniforms,
    show(count) {
      geometry.instanceCount = Math.max(count - 1, 0);
      buffer.needsUpdate = true;
      strip.needsUpdate = true;
    },
    aim(camera, toEarth, height) {
      turn.multiplyMatrices(toEarth, camera.matrixWorld).decompose(place, spin, scale);
      const lens = uniforms.uClip.value.copy(camera.projectionMatrix);
      DEPTH_ROW.forEach((index) => {
        lens.elements[index] = 0;
      });
      lens.multiply(look.makeRotationFromQuaternion(spin.invert()));
      place.multiplyScalar(EARTH_KM);
      const away = place.length();
      uniforms.uEye.value.copy(place).sub(ORIGIN_KM);
      uniforms.uGlobe.value.set(
        -place.x,
        -place.y,
        -place.z,
        (away - EARTH_KM) * (away + EARTH_KM),
      );
      uniforms.uFocal.value = (camera.projectionMatrix.elements[5] * height) / 2;
    },
  };
}
