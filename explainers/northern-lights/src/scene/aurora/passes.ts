import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from 'three';
import type { IUniform, Texture } from 'three';
import type { ResourceTracker } from '@core/scene/resources';
import type { MapRenderer } from '../worlds';

const CORNERS = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

export function picture(samples = 0): WebGLRenderTarget {
  return new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
    samples,
  });
}

const COVER_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D uFrom;
uniform vec2 uStep;
varying vec2 vAt;
void main() {
  vec3 sum = texture2D(uFrom, vAt).rgb * .1963;
  for (int side = -1; side <= 1; side += 2) {
    vec2 step = uStep * float(side);
    sum += texture2D(uFrom, vAt + step * 1.411).rgb * .2969;
    sum += texture2D(uFrom, vAt + step * 3.294).rgb * .0945;
    sum += texture2D(uFrom, vAt + step * 5.176).rgb * .0104;
  }
  gl_FragColor = vec4(sum, 1.);
}
`;

const SOFTEN_FRAGMENT = /* glsl */ `
uniform sampler2D uFrom;
uniform vec2 uStep;
varying vec2 vAt;
vec3 kept(vec2 at) {
  vec3 light = texture2D(uFrom, at).rgb;
  return light * 1.7 / (1. + .7 * max(light.r, max(light.g, light.b)));
}
void main() {
  vec3 sum = kept(vAt) * .1963;
  for (int side = -1; side <= 1; side += 2) {
    vec2 step = uStep * float(side);
    sum += kept(vAt + step * 1.411) * .2969;
    sum += kept(vAt + step * 3.294) * .0945;
    sum += kept(vAt + step * 5.176) * .0104;
  }
  gl_FragColor = vec4(sum, 1.);
}
`;

const JOIN_FRAGMENT = /* glsl */ `
uniform sampler2D uNear, uWide;
varying vec2 vAt;
void main() {
  gl_FragColor = vec4(texture2D(uNear, vAt).rgb * .5 + texture2D(uWide, vAt).rgb * .5, 1.);
}
`;

interface Pass {
  readonly into: WebGLRenderTarget;
  readonly share: number;
  readonly scene: Scene;
  readonly mesh: Mesh;
  resize(): void;
}

const NEAR_SHARE = 4;
const WIDE_SHARE = 14;

export interface Glow {
  readonly texture: Texture;
  readonly meshes: readonly Mesh[];
  draw(renderer: MapRenderer): void;
  resize(width: number, height: number): void;
}

export function buildGlow(tracker: ResourceTracker, from: Texture): Glow {
  const geometry = tracker.track(new BufferGeometry());
  geometry.setAttribute('position', new BufferAttribute(CORNERS, 3));
  const camera = new Camera();
  const cover = (
    share: number,
    fragmentShader: string,
    uniforms: Record<string, IUniform>,
    resize = () => undefined as void,
  ): Pass => {
    const material = tracker.track(
      new ShaderMaterial({
        vertexShader: COVER_VERTEX,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
      }),
    );
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    return { into: tracker.track(picture()), share, scene: new Scene().add(mesh), mesh, resize };
  };
  const blur = (source: Texture, share: number, first = BLUR_FRAGMENT): Pass[] => {
    const steps = [new Vector2(), new Vector2()];
    const across = cover(
      share,
      first,
      { uFrom: { value: source }, uStep: { value: steps[0] } },
      () => steps[0].set(1 / across.into.width, 0),
    );
    const down = cover(
      share,
      BLUR_FRAGMENT,
      { uFrom: { value: across.into.texture }, uStep: { value: steps[1] } },
      () => steps[1].set(0, 1 / down.into.height),
    );
    return [across, down];
  };
  const near = blur(from, NEAR_SHARE, SOFTEN_FRAGMENT);
  const wide = blur(near[1].into.texture, WIDE_SHARE);
  const join = cover(NEAR_SHARE, JOIN_FRAGMENT, {
    uNear: { value: near[1].into.texture },
    uWide: { value: wide[1].into.texture },
  });
  const passes = [...near, ...wide, join];
  return {
    texture: join.into.texture,
    meshes: passes.map(({ mesh }) => mesh),
    draw(renderer) {
      passes.forEach(({ into, scene }) => {
        renderer.setRenderTarget(into);
        renderer.render(scene, camera);
      });
    },
    resize(width, height) {
      passes.forEach(({ into, share, resize }) => {
        into.setSize(Math.max(1, Math.ceil(width / share)), Math.max(1, Math.ceil(height / share)));
        resize();
      });
    },
  };
}
