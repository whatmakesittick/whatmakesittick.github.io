import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  Color,
  CustomBlending,
  DataTexture,
  DataUtils,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RedFormat,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import type { WebGLRenderer } from 'three';
import { LAYERS, METRE } from '../constants';
import { FLAT_VERTEX, LAID_FRAGMENT, LAID_VERTEX, MARCH_FRAGMENT } from '../shaders/cloudShader';
import type { Air } from './air';
import { cloudRoom } from './cloudShape';
import type { CloudLook, CloudShape } from './cloudShape';
import { shaded, unpicked } from './context';
import type { EffectContext, GroundAt } from './context';

export interface Cloud {
  readonly mesh: Mesh;
  prepare(renderer: WebGLRenderer): Promise<void>;
  setShape(shape: CloudShape): void;
  setLook(look: CloudLook): void;
  setWay(east: number, south: number): void;
}

const PIXELS = { software: 40_000, full: 190_000 } as const;
const STEPS = { software: 26, full: 56 } as const;
const GROUND = { cells: 128, halfM: 1800 } as const;
const PICTURES_PER_SECOND = 20;

function sheet(): BufferGeometry {
  const corners = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
  return new BufferGeometry().setAttribute('position', new BufferAttribute(corners, 3));
}

function groundMap(groundAt: GroundAt): DataTexture {
  const { cells, halfM } = GROUND;
  const placeOf = (cell: number) => (((cell + 0.5) / cells) * 2 - 1) * halfM;
  const heights = Uint16Array.from({ length: cells * cells }, (_, index) =>
    DataUtils.toHalfFloat(groundAt(placeOf(index % cells), placeOf(Math.floor(index / cells)))),
  );
  const map = new DataTexture(heights, cells, cells, RedFormat, HalfFloatType);
  map.minFilter = LinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

function shapeUniforms() {
  return {
    uLow: { value: new Vector3() },
    uHigh: { value: new Vector3() },
    uStem: { value: new Vector3() },
    uFoot: { value: new Vector2() },
    uSpan: { value: new Vector2() },
    uBody: { value: new Vector4(1, 1, 0, 0) },
    uCap: { value: new Vector4() },
    uVeil: { value: new Vector4() },
    uDust: { value: new Vector4() },
    uDustFrom: { value: 0 },
    uWay: { value: new Vector2(1, 0) },
    uDense: { value: 1 },
    uPace: { value: 0 },
    uThin: { value: 1 },
    uGasTone: { value: new Color() },
    uAshTone: { value: new Color() },
    uDustTone: { value: new Color() },
  };
}

function eyeUniforms() {
  return {
    uRays: { value: new Matrix4() },
    uLens: { value: new Matrix4() },
    uEye: { value: new Vector3() },
    uAhead: { value: new Vector3() },
    uTexel: { value: new Vector2() },
  };
}

function createWatch(air: Air) {
  const seenFrom = new Matrix4();
  const lens = new Matrix4();
  let drawnVersion = -1;
  let drawnTick = -1;
  let lastTime = Number.NaN;
  return (camera: Camera, version: number): number | null => {
    const time: number = air.uniforms.uTime.value;
    const isPaused = time === lastTime;
    const tick = Math.floor(time * PICTURES_PER_SECOND);
    const hasMoved = !seenFrom.equals(camera.matrixWorld) || !lens.equals(camera.projectionMatrix);
    lastTime = time;
    if (!hasMoved && tick === drawnTick && (version === drawnVersion || !isPaused)) return null;
    drawnVersion = version;
    drawnTick = tick;
    seenFrom.copy(camera.matrixWorld);
    lens.copy(camera.projectionMatrix);
    return tick / PICTURES_PER_SECOND;
  };
}

export function buildCloud(context: EffectContext, group: string, groundAt: GroundAt): Cloud {
  const { air, tracker, software } = context;
  const quality = software ? 'software' : 'full';
  const target = tracker.track(new WebGLRenderTarget(1, 1, { count: 2, depthBuffer: false }));
  const [lightMap, farMap] = target.textures;
  farMap.minFilter = NearestFilter;
  farMap.magFilter = NearestFilter;
  const eye = eyeUniforms();
  const form = shapeUniforms();
  const uTime = { value: 0 };
  const uAmount = { value: 1 };
  const { halfM } = GROUND;
  const march = shaded(
    context,
    group,
    {
      ...form,
      uTime,
      uRays: eye.uRays,
      uEye: eye.uEye,
      uGround: { value: tracker.track(groundMap(groundAt)) },
      uGroundBox: { value: new Vector4(-halfM, -halfM, 0.5 / halfM, 0.5 / halfM) },
    },
    {
      vertexShader: FLAT_VERTEX,
      fragmentShader: MARCH_FRAGMENT,
      glslVersion: GLSL3,
      defines: { STEPS: STEPS[quality] },
      depthTest: false,
      depthWrite: false,
    },
  );
  const geometry = tracker.track(sheet());
  const pass = new Scene();
  pass.add(unpicked(new Mesh(geometry, march)));
  const flatCamera = new Camera();
  const laid = shaded(
    context,
    group,
    { ...eye, uLight: { value: lightMap }, uFar: { value: farMap }, uAmount },
    {
      vertexShader: LAID_VERTEX,
      fragmentShader: LAID_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    },
  );
  const mesh = unpicked(new Mesh(geometry, laid));
  mesh.renderOrder = LAYERS.cloud;

  const size = new Vector2();
  const fit = (renderer: WebGLRenderer): boolean => {
    const shown = renderer.getRenderTarget();
    if (shown) size.set(shown.width, shown.height);
    else renderer.getDrawingBufferSize(size);
    const share = Math.sqrt(PIXELS[quality] / (size.x * size.y));
    size.multiplyScalar(Math.min(1, share)).floor().clampScalar(1, PIXELS[quality]);
    if (target.width === size.x && target.height === size.y) return false;
    target.setSize(size.x, size.y);
    eye.uTexel.value.set(1 / size.x, 1 / size.y);
    return true;
  };
  const into = <T>(renderer: WebGLRenderer, draw: () => T): T => {
    const shown = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const drawn = draw();
    renderer.setRenderTarget(shown);
    return drawn;
  };

  let version = 0;
  const watch = createWatch(air);
  const turn = new Matrix4();
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    if (fit(renderer)) version += 1;
    const time = watch(camera, version + air.version());
    if (time === null) return;
    uTime.value = time;
    turn.extractRotation(camera.matrixWorld);
    eye.uRays.value.multiplyMatrices(turn, camera.projectionMatrixInverse);
    eye.uLens.value.copy(camera.projectionMatrix);
    eye.uEye.value.setFromMatrixPosition(camera.matrixWorld).divideScalar(METRE);
    eye.uAhead.value.set(0, 0, -1).applyMatrix4(turn);
    into(renderer, () => renderer.render(pass, flatCamera));
  };

  let shape: CloudShape | null = null;
  let look: CloudLook | null = null;
  const changed = () => {
    version += 1;
    if (!shape || !look) return;
    const { x, y } = form.uWay.value;
    const { low, high } = cloudRoom(shape, look, [x, y]);
    form.uLow.value.set(...low);
    form.uHigh.value.set(...high);
  };
  return {
    mesh,
    async prepare(renderer) {
      await into(renderer, () => renderer.compileAsync(pass, flatCamera));
    },
    setShape(next) {
      shape = next;
      const { from, foot, span, startM, topM, growth, bend, cap } = next;
      form.uStem.value.set(...from);
      form.uFoot.value.set(...foot);
      form.uSpan.value.set(...span);
      form.uBody.value.set(startM, topM, growth, bend);
      if (cap) form.uCap.value.set(cap.atM, cap.thickM, cap.spreadM, 1);
      else form.uCap.value.w = 0;
      changed();
    },
    setLook(next) {
      look = next;
      const { ash, dust } = next;
      mesh.visible = next.amount > 0;
      uAmount.value = next.amount;
      form.uDense.value = next.density;
      form.uThin.value = next.thinStart;
      form.uPace.value = next.pace;
      form.uGasTone.value.set(next.tone);
      form.uAshTone.value.set(next.ashTone);
      form.uDustTone.value.set(next.dustTone);
      form.uVeil.value.set(ash.amount, ash.reachM, ash.wideM, ash.fromM);
      form.uDust.value.set(dust.amount, dust.reachM, dust.highM, dust.wideM);
      form.uDustFrom.value = dust.fromM;
      changed();
    },
    setWay(east, south) {
      form.uWay.value.set(east, south).normalize();
      changed();
    },
  };
}
