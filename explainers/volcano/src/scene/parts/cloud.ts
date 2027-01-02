import {
  Camera,
  Color,
  CustomBlending,
  GLSL3,
  HalfFloatType,
  Matrix4,
  Mesh,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import type { WebGLRenderer } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { LAYERS, METRE } from '../constants';
import { coveringTriangle } from '@core/scene/geometry/fullscreen';
import { FLAT_VERTEX, LAID_FRAGMENT, LAID_VERTEX, MARCH_FRAGMENT } from '../shaders/cloudShader';
import { COLUMN_FRAGMENT } from '../shaders/columnShader';
import { cloudRoom } from './cloudShape';
import type { CloudLook, CloudShape } from './cloudShape';
import { shaded, unpicked } from './context';
import type { PartContext, Quality } from './context';

export interface Cloud {
  readonly mesh: Mesh;
  isUnfinished(): boolean;
  simplify(): boolean;
  enrich(): boolean;
  warmUp(): void;
  show(shape: CloudShape, look: CloudLook): void;
}

interface Pass {
  readonly scene: Scene;
  readiness: 'cold' | 'warming' | 'ready';
}

interface Effort {
  readonly pixels: number;
  readonly steps: number;
  readonly picturesPerSecond: number;
  readonly framesPerPicture: number;
}

const EFFORTS: Readonly<Record<Quality, readonly Effort[]>> = {
  software: [{ pixels: 30_000, steps: 46, picturesPerSecond: 5, framesPerPicture: 1 }],
  small: [
    { pixels: 72_000, steps: 42, picturesPerSecond: 12, framesPerPicture: 3 },
    { pixels: 48_000, steps: 38, picturesPerSecond: 8, framesPerPicture: 4 },
    { pixels: 32_000, steps: 34, picturesPerSecond: 5, framesPerPicture: 5 },
  ],
  full: [
    { pixels: 170_000, steps: 72, picturesPerSecond: 18, framesPerPicture: 2 },
    { pixels: 90_000, steps: 44, picturesPerSecond: 14, framesPerPicture: 3 },
    { pixels: 55_000, steps: 38, picturesPerSecond: 8, framesPerPicture: 4 },
  ],
};

function shapeUniforms() {
  return {
    uFrom: { value: new Vector3() },
    uUpTo: { value: new Vector3() },
    uStem: { value: new Vector3() },
    uFoot: { value: new Vector2() },
    uSpan: { value: new Vector2() },
    uBody: { value: new Vector4(1, 1, 0, 0) },
    uCap: { value: new Vector4() },
    uVeil: { value: new Vector4() },
    uDust: { value: new Vector4() },
    uDustFrom: { value: 0 },
    uDense: { value: 1 },
    uPace: { value: 0 },
    uSeed: { value: 0 },
    uGrain: { value: 1 },
    uCurl: { value: 1 },
    uWisp: { value: 1 },
    uThin: { value: 1 },
    uThick: { value: 1 },
    uFade: { value: 0 },
    uYield: { value: 0 },
    uKey: { value: new Vector3(0, 1, 0) },
    uCrisp: { value: 0 },
    uGasTone: { value: new Color() },
    uFootTone: { value: new Color() },
    uAshTone: { value: new Color() },
    uDustTone: { value: new Color() },
  };
}

type ShapeUniforms = ReturnType<typeof shapeUniforms>;

function takeShape(form: ShapeUniforms, shape: CloudShape): void {
  const { from, foot, span, startM, topM, growth, bend, seed, cap } = shape;
  form.uStem.value.set(...from);
  form.uFoot.value.set(...foot);
  form.uSpan.value.set(...span);
  form.uBody.value.set(startM, topM, growth, bend);
  form.uSeed.value = seed;
  form.uCrisp.value = cap ? 1 : 0;
  if (cap) form.uCap.value.set(cap.atM, cap.thickM, cap.spreadM, cap.settled);
}

function takeLook(form: ShapeUniforms, look: CloudLook): void {
  const { ash, dust } = look;
  form.uDense.value = look.density;
  form.uThin.value = look.thinStart;
  form.uThick.value = look.thinEnd;
  form.uFade.value = look.fade;
  form.uYield.value = look.yields ? 1 : 0;
  form.uKey.value.set(...look.key);
  form.uPace.value = look.pace;
  form.uGrain.value = look.grain;
  form.uCurl.value = look.curl;
  form.uWisp.value = look.wisp;
  form.uGasTone.value.set(look.tone);
  form.uFootTone.value.set(look.footTone);
  form.uAshTone.value.set(look.ashTone);
  form.uDustTone.value.set(look.dustTone);
  form.uVeil.value.set(ash.amount, ash.reachM, ash.wideM, ash.fromM);
  form.uDust.value.set(dust.amount, dust.reachM, dust.highM, dust.wideM);
  form.uDustFrom.value = dust.fromM;
}

class Sight {
  readonly rays = new Matrix4();
  readonly lens = new Matrix4();
  readonly eye = new Vector3();
  readonly ahead = new Vector3();
  private readonly turn = new Matrix4();
  private readonly world = new Matrix4();
  private readonly inMetres = new Matrix4().makeScale(METRE, METRE, METRE);

  takes(camera: Camera): boolean {
    if (this.world.equals(camera.matrixWorld) && this.lens.equals(camera.projectionMatrix))
      return false;
    this.world.copy(camera.matrixWorld);
    this.lens.copy(camera.projectionMatrix);
    this.turn.extractRotation(this.world);
    this.rays.multiplyMatrices(this.turn, camera.projectionMatrixInverse);
    this.eye.setFromMatrixPosition(this.world).divideScalar(METRE);
    this.ahead.set(0, 0, -1).applyMatrix4(this.turn);
    return true;
  }

  isLike(other: Sight): boolean {
    return this.world.equals(other.world) && this.lens.equals(other.lens);
  }

  clipOfMetres(camera: Camera, into: Matrix4): Matrix4 {
    return into
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(this.inMetres);
  }
}

export function buildCloud(context: PartContext): Cloud {
  const { air, tracker, quality } = context;
  const efforts = EFFORTS[quality];
  let level = 0;
  const target = tracker.track(new WebGLRenderTarget(1, 1, { count: 2, depthBuffer: false }));
  const [lightMap, farMap] = target.textures;
  lightMap.type = HalfFloatType;
  farMap.minFilter = NearestFilter;
  farMap.magFilter = NearestFilter;
  const form = shapeUniforms();
  const now = new Sight();
  const drawn = new Sight();
  const uTime = { value: 0 };
  const uAmount = { value: 1 };
  const uSteps = { value: efforts[0].steps };
  const uTexel = { value: new Vector2(1, 1) };
  const uDrawn = { value: new Matrix4() };
  const uMoved = { value: 0 };
  const geometry = tracker.track(coveringTriangle());
  const passOf = (fragmentShader: string): Pass => {
    const march = shaded(
      context,
      UNDIMMED_GROUP,
      { ...form, uTime, uSteps, uRays: { value: now.rays }, uEye: { value: now.eye } },
      {
        vertexShader: FLAT_VERTEX,
        fragmentShader,
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
      },
    );
    const scene = new Scene();
    scene.add(unpicked(new Mesh(geometry, march)));
    return { scene, readiness: 'cold' };
  };
  const passes = { gas: passOf(MARCH_FRAGMENT), ash: passOf(COLUMN_FRAGMENT) };
  let pass = passes.gas;
  const flat = new Camera();
  const laid = shaded(
    context,
    UNDIMMED_GROUP,
    {
      ...form,
      uTime,
      uLight: { value: lightMap },
      uFar: { value: farMap },
      uRays: { value: now.rays },
      uLens: { value: now.lens },
      uEye: { value: now.eye },
      uAhead: { value: now.ahead },
      uDrawn,
      uMoved,
      uTexel,
      uAmount,
    },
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
  mesh.name = 'cloud';
  mesh.renderOrder = LAYERS.cloud;

  const size = new Vector2();
  const fit = (renderer: WebGLRenderer): boolean => {
    const shown = renderer.getRenderTarget();
    if (shown) size.set(shown.width, shown.height);
    else renderer.getDrawingBufferSize(size);
    const { pixels } = efforts[level];
    const share = Math.sqrt(pixels / (size.x * size.y));
    size.multiplyScalar(Math.min(1, share)).floor().clampScalar(1, pixels);
    if (target.width === size.x && target.height === size.y) return false;
    target.setSize(size.x, size.y);
    uTexel.value.set(1 / size.x, 1 / size.y);
    return true;
  };
  const into = <T>(renderer: WebGLRenderer, draw: () => T): T => {
    const shown = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const result = draw();
    renderer.setRenderTarget(shown);
    return result;
  };

  let changes = 0;
  let drawnVersion = -1;
  let drawnTick = -1;
  let frames = 0;
  let lastTime = Number.NaN;
  let waiting = false;
  let amount = 1;
  let warmsAll = false;
  let memory: WebGLRenderer['properties'] | null = null;
  const warm = (renderer: WebGLRenderer, cold: Pass): void => {
    cold.readiness = 'warming';
    void into(renderer, () => renderer.compileAsync(cold.scene, flat)).then(() => {
      cold.readiness = 'ready';
    });
  };
  const isDue = (moving: boolean, tick: number, version: number, isPaused: boolean): boolean => {
    if (drawnVersion < 0) return true;
    const rested = frames >= efforts[level].framesPerPicture;
    if (moving) return rested;
    if (!now.isLike(drawn)) return true;
    if (isPaused) return tick !== drawnTick || version !== drawnVersion;
    return rested && tick !== drawnTick;
  };
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    if (pass.readiness !== 'ready') {
      waiting = true;
      uAmount.value = 0;
      if (pass.readiness === 'cold') warm(renderer, pass);
      return;
    }
    uAmount.value = amount;
    const next = warmsAll && Object.values(passes).find(({ readiness }) => readiness === 'cold');
    if (next) warm(renderer, next);
    const isLost = memory !== renderer.properties;
    memory = renderer.properties;
    if (fit(renderer) || isLost) drawnVersion = -1;
    const time: number = air.uniforms.uTime.value;
    const isPaused = time === lastTime;
    lastTime = time;
    const { picturesPerSecond } = efforts[level];
    const tick = Math.floor(time * picturesPerSecond);
    const version = changes + air.version;
    const moving = now.takes(camera);
    frames += 1;
    if (isDue(moving, tick, version, isPaused)) {
      frames = 0;
      drawnVersion = version;
      drawnTick = tick;
      uTime.value = tick / picturesPerSecond;
      drawn.takes(camera);
      drawn.clipOfMetres(camera, uDrawn.value);
      into(renderer, () => renderer.render(pass.scene, flat));
    }
    waiting = !now.isLike(drawn) || (isPaused && version !== drawnVersion);
    uMoved.value = now.isLike(drawn) ? 0 : 1;
  };

  const goTo = (wanted: number): boolean => {
    if (!efforts[wanted]) return false;
    level = wanted;
    uSteps.value = efforts[level].steps;
    drawnVersion = -1;
    return true;
  };

  return {
    mesh,
    isUnfinished: () => mesh.visible && waiting,
    warmUp() {
      warmsAll = true;
    },
    simplify: () => goTo(level + 1),
    enrich: () => goTo(level - 1),
    show(shape, look) {
      changes += 1;
      mesh.visible = look.amount > 0;
      amount = look.amount;
      if (!mesh.visible) return;
      const wanted = shape.cap ? passes.ash : passes.gas;
      if (wanted !== pass) drawnVersion = -1;
      pass = wanted;
      takeShape(form, shape);
      takeLook(form, look);
      const { x, y } = air.uniforms.uWay.value;
      const { low, high } = cloudRoom(shape, look, [x, y]);
      form.uFrom.value.set(...low);
      form.uUpTo.value.set(...high);
    },
  };
}
