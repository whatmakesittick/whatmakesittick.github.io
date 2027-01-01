import { Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import type { Object3D } from 'three';
import type { LandAt } from '../../geometry/land';

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec2 uHalf;
uniform float uSoft;
varying vec2 vAt;
void main() {
  vec2 off = max(abs(vAt - .5) * 2. * (uHalf + uSoft) - uHalf + uSoft * .6, 0.);
  float share = exp(-dot(off, off) / (uSoft * uSoft * .32));
  gl_FragColor = vec4(vec3(.012, .013, .016), share * .74);
}
`;

const SOFT_M = 0.9;
const LIFT_M = 0.03;
const CELLS = [8, 20] as const;

export function shadowUnder(
  thing: Object3D,
  [wide, long]: readonly [wide: number, long: number],
  ahead: number,
  landAt: LandAt,
): Mesh<PlaneGeometry, ShaderMaterial> {
  const geometry = new PlaneGeometry(wide + 2 * SOFT_M, long + 2 * SOFT_M, ...CELLS)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, ahead);
  const places = geometry.getAttribute('position');
  const { x, y, z } = thing.position;
  const [cos, sin] = [Math.cos(thing.rotation.y), Math.sin(thing.rotation.y)];
  for (let at = 0; at < places.count; at += 1) {
    const [aside, along] = [places.getX(at), places.getZ(at)];
    const spot = [x + aside * cos + along * sin, z - aside * sin + along * cos] as const;
    places.setY(at, landAt(...spot) - y + LIFT_M);
  }
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uHalf: { value: new Vector2(wide / 2, long / 2) }, uSoft: { value: SOFT_M } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  return new Mesh(geometry, material);
}
