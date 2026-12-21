import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import type { Intersection, WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import type { Point } from '../../../ids';
import { createXray, keepsFixtureHit, openFromOutside, tagZone, ZONE } from './xray';
import type { Reach, Zone } from './xray';

const POST_X = 0.55;
const POST_Z = 0.5;
const SUBJECT: Point = [0, 1.1, POST_Z];
const REACH: Reach[] = [
  {
    axes: [
      [
        [-POST_X, 0, POST_Z],
        [-POST_X, 2.4, POST_Z],
      ],
    ],
    blocks: true,
  },
  {
    axes: [
      [
        [POST_X, 0, POST_Z],
        [POST_X, 2.4, POST_Z],
      ],
    ],
    blocks: true,
  },
  {
    axes: [
      [
        [-0.7, 2.45, POST_Z],
        [0.7, 2.45, POST_Z],
      ],
    ],
    blocks: false,
  },
];
const SHADER_SOURCE =
  '#include <common>\n#include <begin_vertex>\n#include <clipping_planes_fragment>';

function fadesFrom(eye: Point, target: Point = SUBJECT): Vector3 {
  const xray = createXray(REACH);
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

  it('lets label rays pass a post only while it is dissolved', () => {
    const xray = createXray(REACH);
    const material = xray.patch(new MeshStandardMaterial());
    const hitOn = (zone: Zone) =>
      ({
        object: new Mesh(tagZone(new BoxGeometry(), zone), material),
        face: { a: 0 },
      }) as unknown as Intersection;
    const camera = new PerspectiveCamera(40, 1.6, 0.01, 80);
    camera.position.set(-2.2, 1.2, 0.6);
    camera.lookAt(...SUBJECT);
    camera.updateMatrixWorld(true);
    xray.setDistance(camera.position.distanceTo(new Vector3(...SUBJECT)));
    xray.follow(camera);
    expect(keepsFixtureHit(hitOn(ZONE.right))).toBe(false);
    expect(keepsFixtureHit(hitOn(ZONE.left))).toBe(true);
    expect(keepsFixtureHit(hitOn(ZONE.none))).toBe(true);
  });

  it('opens the near cheek only to a close camera on its outer side', () => {
    const material = new MeshStandardMaterial();
    const cheek = openFromOutside(new Mesh(new BoxGeometry(), material));
    cheek.updateMatrixWorld(true);
    const hit = { object: cheek, face: { a: 0 } } as unknown as Intersection;
    const blocksFrom = (eye: Point) => {
      const camera = new PerspectiveCamera(40, 1.6, 0.01, 80);
      camera.position.set(...eye);
      camera.updateMatrixWorld(true);
      cheek.onBeforeRender(
        {} as WebGLRenderer,
        {} as never,
        camera,
        cheek.geometry,
        material,
        null as never,
      );
      return keepsFixtureHit(hit);
    };
    expect(blocksFrom([-0.9, 0.1, 0.1])).toBe(false);
    expect(blocksFrom([0.9, 0.1, 0.1])).toBe(true);
    expect(blocksFrom([-3, 0.1, 0.1])).toBe(true);
  });
});
