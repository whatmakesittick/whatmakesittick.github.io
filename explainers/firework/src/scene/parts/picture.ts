import {
  Group,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { Object3D, Texture, WebGLRenderer } from 'three';
import { toDegrees } from '@core/math';
import type { PartContext } from './context';

export interface PictureFrame {
  readonly uMiddle: { value: Vector3 };
  readonly uReach: { value: number };
  readonly uTight: { value: number };
  subject: Object3D;
  detail: number;
}

export function createPictureFrame(subject: Object3D): PictureFrame {
  return {
    uMiddle: { value: new Vector3() },
    uReach: { value: 1 },
    uTight: { value: 1 },
    subject,
    detail: 1,
  };
}

export interface PictureUniforms {
  readonly uPicture: { value: Texture };
  readonly uPlace: { value: Matrix4 };
}

export interface Picture {
  readonly uniforms: PictureUniforms;
  take(renderer: WebGLRenderer, eye: Vector3): void;
}

const NEAR_M = 1;
const FAR_M = 6000;
const AROUND = { share: 1.2, least: 14 } as const;
const WIDEST_SINE = 0.94;

export const PICTURE_SPOT = `
uniform sampler2D uPicture;
uniform mat4 uPlace;
vec3 spotOf(vec3 place) {
  vec4 at = uPlace * vec4(place, 1.);
  vec2 spot = at.xy / max(at.w, 1e-3) * .5 + .5;
  vec2 edge = smoothstep(0., .1, spot) * smoothstep(1., .9, spot);
  return vec3(spot, edge.x * edge.y * step(1e-3, at.w));
}
`;

export function pictureAngle(radius: number, away: number): number {
  const reach = radius * AROUND.share + AROUND.least;
  return toDegrees(2 * Math.asin(Math.min(reach / Math.max(away, NEAR_M), WIDEST_SINE)));
}

function hasStars(subject: Object3D): boolean {
  let found = false;
  subject.traverseVisible((object) => {
    found ||= !(object instanceof Group);
  });
  return found;
}

export function createPicture(
  { tracker }: PartContext,
  frame: PictureFrame,
  size: number,
): Picture {
  const target = tracker.track(
    new WebGLRenderTarget(size, size, {
      type: HalfFloatType,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      depthBuffer: false,
    }),
  );
  const lens = new PerspectiveCamera(1, 1, NEAR_M, FAR_M);
  const uPlace = { value: new Matrix4() };
  let blank = false;
  return {
    uniforms: { uPicture: { value: target.texture }, uPlace },
    take(renderer, eye) {
      const { uMiddle, uReach, subject, detail } = frame;
      const wasBlank = blank;
      blank = !hasStars(subject);
      if (blank && wasBlank) return;
      target.setSize(size * detail, size * detail);
      lens.position.copy(eye);
      lens.lookAt(uMiddle.value);
      lens.fov = pictureAngle(uReach.value, eye.distanceTo(uMiddle.value));
      lens.updateProjectionMatrix();
      lens.updateMatrixWorld();
      uPlace.value.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse);
      const shown = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(subject, lens);
      renderer.setRenderTarget(shown);
    },
  };
}
