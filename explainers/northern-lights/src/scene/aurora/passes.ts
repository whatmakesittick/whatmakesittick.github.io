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
import type { Texture } from 'three';
import type { ResourceTracker } from '@core/scene/resources';
import type { MapRenderer } from '../worlds';

const CORNERS = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

export function picture(): WebGLRenderTarget {
  return new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });
}

const COVER_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

const blurring = (kept: string) => /* glsl */ `
uniform sampler2D uFrom;
uniform vec2 uStep;
varying vec2 vAt;
vec3 kept(vec2 at) {
  vec3 light = texture2D(uFrom, at).rgb;
  return ${kept};
}
void main() {
  vec3 sum = kept(vAt) * .1963;
  for (int side = -1; side <= 1; side += 2) {
    vec2 step = uStep * float(side);
    sum += kept(vAt + step * 1.411) * .2969 + kept(vAt + step * 3.294) * .0945 + kept(vAt + step * 5.176) * .0104;
  }
  gl_FragColor = vec4(sum, 1.);
}
`;
const BLUR_FRAGMENT = blurring('light');
const SOFTEN_FRAGMENT = blurring('light * 1.7 / (1. + .7 * max(light.r, max(light.g, light.b)))');

const JOIN_FRAGMENT = /* glsl */ `
uniform sampler2D uFrom, uWide;
varying vec2 vAt;
void main() {
  gl_FragColor = vec4((texture2D(uFrom, vAt).rgb + texture2D(uWide, vAt).rgb) * .5, 1.);
}
`;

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
    source: Texture,
    down = 0,
    wide: Texture | null = null,
  ) => {
    const into = tracker.track(picture());
    const step = new Vector2();
    const material = tracker.track(
      new ShaderMaterial({
        vertexShader: COVER_VERTEX,
        fragmentShader,
        uniforms: { uFrom: { value: source }, uWide: { value: wide }, uStep: { value: step } },
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
      }),
    );
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    const resize = (width: number, height: number) => {
      into.setSize(Math.ceil(width / share), Math.ceil(height / share));
      step.set((1 - down) / into.width, down / into.height);
    };
    return { into, scene: new Scene().add(mesh), mesh, resize };
  };
  const softened = cover(NEAR_SHARE, SOFTEN_FRAGMENT, from);
  const near = cover(NEAR_SHARE, BLUR_FRAGMENT, softened.into.texture, 1);
  const across = cover(WIDE_SHARE, BLUR_FRAGMENT, near.into.texture);
  const wide = cover(WIDE_SHARE, BLUR_FRAGMENT, across.into.texture, 1);
  const join = cover(NEAR_SHARE, JOIN_FRAGMENT, near.into.texture, 0, wide.into.texture);
  const passes = [softened, near, across, wide, join];
  return {
    texture: join.into.texture,
    meshes: passes.map(({ mesh }) => mesh),
    draw(renderer) {
      passes.forEach(({ into, scene }) => {
        renderer.setRenderTarget(into);
        renderer.render(scene, camera);
      });
    },
    resize: (width, height) => passes.forEach(({ resize }) => resize(width, height)),
  };
}
