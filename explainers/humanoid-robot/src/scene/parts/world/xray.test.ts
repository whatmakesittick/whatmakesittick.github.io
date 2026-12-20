import { MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import type { WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import type { Point } from '../../../ids';
import { FixtureXray, ZONE } from './xray';
import type { ZoneReach } from './xray';

const POST_X = 0.55;
const POST_Z = 0.5;
const SUBJECT: Point = [0, 1.1, POST_Z];
const REACH: ZoneReach = {
  [ZONE.right]: {
    axes: [
      [
        [-POST_X, 0, POST_Z],
        [-POST_X, 2.4, POST_Z],
      ],
    ],
    blocks: true,
  },
  [ZONE.left]: {
    axes: [
      [
        [POST_X, 0, POST_Z],
        [POST_X, 2.4, POST_Z],
      ],
    ],
    blocks: true,
  },
  [ZONE.crossbar]: {
    axes: [
      [
        [-0.7, 2.45, POST_Z],
        [0.7, 2.45, POST_Z],
      ],
    ],
    blocks: false,
  },
};
const SHADER_SOURCE =
  '#include <common>\n#include <begin_vertex>\n#include <clipping_planes_fragment>';

function fadesFrom(eye: Point, target: Point = SUBJECT): Vector3 {
  const xray = new FixtureXray(REACH);
  const material = xray.patch(new MeshStandardMaterial());
  const shader = {
    uniforms: {},
    vertexShader: SHADER_SOURCE,
    fragmentShader: SHADER_SOURCE,
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as WebGLRenderer);
  const camera = new PerspectiveCamera(40, 1.6, 0.01, 80);
  camera.position.set(...eye);
  camera.lookAt(...target);
  camera.updateMatrixWorld(true);
  xray.setDistance(camera.position.distanceTo(new Vector3(...target)));
  xray.follow(camera);
  return (shader.uniforms.uFixtureFade as { value: Vector3 }).value;
}

describe('fixture x-ray', () => {
  it('dissolves the post that stands between a close camera and the robot', () => {
    const fade = fadesFrom([-2.2, 1.2, 0.6]);
    expect(fade.x).toBe(1);
    expect(fade.y).toBe(0);
  });

  it('keeps the posts whole from a wide view and behind the subject', () => {
    expect(fadesFrom([-6.5, 2, 3]).x).toBe(0);
    expect(fadesFrom([0, 1.2, -1.5]).toArray()).toEqual([0, 0, 0]);
  });

  it('dissolves any part the camera comes within reach of', () => {
    expect(fadesFrom([-POST_X - 0.2, 1.2, POST_Z + 0.1], [-POST_X - 0.2, 1.2, -1]).x).toBe(1);
    expect(fadesFrom([0, 2.2, POST_Z + 0.2], [0, 2.2, -1]).z).toBe(1);
  });
});
