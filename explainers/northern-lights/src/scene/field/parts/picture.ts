import {
  Camera,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { Camera as AnyCamera, Object3D, ShaderMaterial } from 'three';
import { GLOWING, geometryOf, level, shaded, unpicked } from '../context';
import type { FieldContext, Uniforms } from '../context';
import {
  COVER_VERTEX,
  FINAL_FRAGMENT,
  GROW_FRAGMENT,
  PLASMA_FRAGMENT,
  SHRINK_FRAGMENT,
} from '../shaders/picture';
import type { Compile } from '../../worlds';

const COVERING = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
const FIRST_SHRINK = 4;
const LEVELS = 5;
const KEEPS = 1.05;
const GLOW = 0.05;
const UNSHADED = { depthTest: false, depthWrite: false } as const;

function target(): WebGLRenderTarget {
  return new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
}

export interface Picture {
  readonly scene: Scene;
  readonly screen: Object3D;
  warmUp(compile: Compile): void;
}

export function buildPicture(context: FieldContext, plasma: Uniforms): Picture {
  const { tracker, renderer, shared } = context;
  const scene = new Scene();
  const sharp = tracker.track(target());
  const [down, up] = [0, 1].map(() =>
    Array.from({ length: LEVELS }, () => tracker.track(target())),
  );
  const cover = tracker.track(geometryOf({ position: [3, COVERING] }, [0, 1, 2]));
  const eye = { uBack: { value: new Matrix4() }, uEye: { value: new Vector3() } };
  const pass = (fragmentShader: string, uniforms: Uniforms, glows = false): ShaderMaterial =>
    shaded(context, uniforms, {
      vertexShader: COVER_VERTEX,
      fragmentShader,
      ...(glows ? GLOWING : UNSHADED),
    });
  const from = { value: sharp.texture };
  const uStep = { value: new Vector2() };
  const own = { value: sharp.texture };
  const shrink = pass(SHRINK_FRAGMENT, { uFrom: from, uStep });
  const growing = (gain: number) =>
    pass(GROW_FRAGMENT, { uFrom: from, uOwn: own, uStep, uKeep: level(KEEPS), uGain: level(gain) });
  const [grow, last] = [growing(1), growing(GLOW)];
  const plasmaPass = pass(PLASMA_FRAGMENT, { ...eye, ...plasma }, true);
  const final = pass(FINAL_FRAGMENT, {
    ...eye,
    uSharp: { value: sharp.texture },
    uSoft: { value: up[0].texture },
  });
  const flat = new Camera();
  const [blur, soft] = [new Scene(), new Scene()];
  const wipe = unpicked(new Mesh(cover, shrink), 0);
  blur.add(wipe);
  const glow = unpicked(new Mesh(cover, last), 0);
  soft.add(glow, unpicked(new Mesh(cover, plasmaPass), 1));

  const size = new Vector2();
  const resize = () => {
    renderer.getDrawingBufferSize(size);
    if (size.equals(shared.uView.value)) return;
    shared.uView.value.copy(size);
    sharp.setSize(size.x, size.y);
    [down, up].forEach((chain) =>
      chain.forEach((each, at) => {
        const share = FIRST_SHRINK * 2 ** at;
        each.setSize(
          Math.max(Math.ceil(size.x / share), 1),
          Math.max(Math.ceil(size.y / share), 1),
        );
      }),
    );
  };
  const into = (
    each: WebGLRenderTarget,
    what: Scene,
    source: WebGLRenderTarget,
    spread: number,
  ): void => {
    from.value = source.texture;
    uStep.value.set(spread / source.width, spread / source.height);
    renderer.setRenderTarget(each);
    renderer.render(what, flat);
  };
  const take = (camera: AnyCamera) => {
    resize();
    eye.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    eye.uBack.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(sharp);
    renderer.render(scene, camera);
    wipe.material = shrink;
    down.forEach((each, at) => into(each, blur, at ? down[at - 1] : sharp, 1));
    wipe.material = grow;
    let source = down[LEVELS - 1];
    for (let at = LEVELS - 2; at > 0; at -= 1) {
      own.value = down[at].texture;
      into(up[at], blur, source, 1);
      source = up[at];
    }
    own.value = down[0].texture;
    into(up[0], soft, source, 1);
    renderer.setRenderTarget(before);
  };
  const screen = unpicked(new Mesh(cover, final), 0);
  screen.name = 'picture';
  screen.onBeforeRender = (_renderer, _scene, camera) => take(camera);
  return {
    scene,
    screen,
    warmUp(compile) {
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(sharp);
      [scene, soft].forEach((each) => compile(each));
      [shrink, grow].forEach((material) => {
        wipe.material = material;
        compile(blur);
      });
      renderer.setRenderTarget(before);
    },
  };
}
