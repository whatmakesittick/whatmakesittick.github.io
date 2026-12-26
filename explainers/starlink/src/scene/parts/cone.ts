import { Color, CylinderGeometry, FrontSide, Mesh, Vector3 } from 'three';
import type { IUniform } from 'three';
import { LAYERS } from '../constants';
import { GLOWING, shaded } from './context';
import type { PartContext, SceneGroup } from './context';
import { SEEN_GLSL } from './glsl';

const SIDES = 96;
const UP = new Vector3(0, 1, 0);

const VERTEX = /* glsl */ `
uniform float uStart;
uniform float uEnd;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vAlong;
void main() {
  vAlong = position.y;
  float radius = mix(uStart, uEnd, vAlong);
  vec4 world = modelMatrix * vec4(position.x * radius, position.y, position.z * radius, 1.);
  float length2 = length(modelMatrix[1].xyz);
  vec3 lean = vec3(position.x, (uStart - uEnd) / length2, position.z);
  vNormal = mat3(modelMatrix) * vec3(lean.x, lean.y / length2, lean.z);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${SEEN_GLSL}
uniform vec3 uColour;
uniform float uLevel;
uniform float uPresence;
uniform float uTime;
uniform float uFlow;
uniform vec2 uFades;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vAlong;
void main() {
  float facing = abs(dot(normalize(vNormal), normalize(cameraPosition - vWorld)));
  float soft = pow(facing, 1.7);
  float ends = smoothstep(0., uFades.x, vAlong) * smoothstep(0., uFades.y, 1. - vAlong);
  float flow = mix(1., .86 + .2 * sin(vAlong * 34. - uTime * 7. * sign(uFlow)), abs(uFlow));
  gl_FragColor = vec4(uColour * seen(soft * ends * flow * uLevel * uPresence), 1.);
  #include <colorspace_fragment>
}
`;

export interface ConeLook {
  readonly color: string;
  readonly fades: readonly [start: number, end: number];
}

export class Cone {
  readonly mesh: Mesh;
  private readonly start: IUniform<number> = { value: 0 };
  private readonly end: IUniform<number> = { value: 0 };
  private readonly level: IUniform<number> = { value: 1 };
  private readonly current: IUniform<number> = { value: 0 };
  private readonly along = new Vector3();

  constructor(
    context: PartContext,
    group: SceneGroup,
    { color, fades }: ConeLook,
    presence: IUniform<number>,
  ) {
    const material = shaded(
      context,
      group,
      {
        uColour: { value: new Color(color) },
        uStart: this.start,
        uEnd: this.end,
        uLevel: this.level,
        uFlow: this.current,
        uFades: { value: [...fades] },
        uPresence: presence,
      },
      { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...GLOWING, side: FrontSide },
    );
    const geometry = new CylinderGeometry(1, 1, 1, SIDES, 1, true).translate(0, 0.5, 0);
    this.mesh = new Mesh(context.tracker.track(geometry), material);
    this.mesh.renderOrder = LAYERS.cones;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => undefined;
  }

  set brightness(level: number) {
    this.level.value = level;
    this.mesh.visible = level > 0;
  }

  set flow(direction: number) {
    this.current.value = direction;
  }

  stretch(from: Vector3, to: Vector3, startRadius: number, endRadius: number): void {
    this.along.subVectors(to, from);
    const length = this.along.length();
    this.mesh.position.copy(from);
    this.mesh.quaternion.setFromUnitVectors(UP, this.along.divideScalar(length));
    this.mesh.scale.set(1, length, 1);
    this.start.value = startRadius;
    this.end.value = endRadius;
  }
}
