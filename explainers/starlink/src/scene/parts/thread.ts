import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, Vector3 } from 'three';
import type { IUniform } from 'three';
import { FULL_TURN } from '@core/math';
import type { PartContext, SceneGroup } from './context';
import { COVERING, shaded } from './context';
import { SEEN_GLSL } from './glsl';

const AXES = 3;

const VERTEX = /* glsl */ `
attribute vec3 aAhead;
attribute float aSide;
attribute float aAlong;
uniform float uPixel;
uniform float uHalo;
varying float vAcross;
varying float vAlong;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  float depth = max(-(viewMatrix * world).z, .02);
  vec3 ahead = mat3(modelMatrix) * aAhead;
  vec3 side = cross(ahead, cameraPosition - world.xyz);
  world.xyz += side / max(length(side), 1e-5) * aSide * uHalo * uPixel * depth;
  vAcross = aSide;
  vAlong = aAlong;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${SEEN_GLSL}
uniform vec3 uColour;
uniform float uCore;
uniform float uHalo;
uniform float uLevel;
uniform float uHaze;
uniform float uPresence;
uniform vec2 uShown;
uniform float uTailed;
uniform float uSolid;
varying float vAcross;
varying float vAlong;
void main() {
  if (vAlong < uShown.x || vAlong > uShown.y) discard;
  float away = abs(vAcross) * uHalo;
  float core = 1. - smoothstep(uCore * .5 - .35, uCore * .5 + .65, away);
  float haze = exp(-away * away / (uHalo * uHalo) * 7.) * (1. - abs(vAcross));
  float along = mix(1., pow(clamp((vAlong - uShown.x) / max(uShown.y - uShown.x, 1e-4), 0., 1.), 2.2), uTailed);
  float light = seen((core + haze * uHaze) * uLevel * uPresence * along);
  vec3 tone = mix(uColour, vec3(1.), core * .22 * min(uLevel, 1.));
  gl_FragColor = vec4(tone * light, min(core * along * 1.4, 1.) * uSolid * uPresence);
  #include <colorspace_fragment>
}
`;

export interface ThreadLook {
  readonly color: string;
  readonly corePx: number;
  readonly haloPx: number;
  readonly haze: number;
  readonly order: number;
  readonly tailed?: boolean;
  readonly solid?: boolean;
}

export type Place = (share: number, into: Vector3) => void;

export class Thread {
  readonly mesh: Mesh;
  private readonly geometry = new BufferGeometry();
  private readonly points: Vector3[];
  private readonly ahead = new Vector3();
  private readonly level: IUniform<number> = { value: 1 };
  private readonly shown = { value: [0, 1] };
  private readonly colour: IUniform<Color>;

  constructor(
    context: PartContext,
    group: SceneGroup,
    steps: number,
    look: ThreadLook,
    presence: IUniform<number>,
  ) {
    const count = (steps + 1) * 2;
    this.points = Array.from({ length: steps + 1 }, () => new Vector3());
    const blank = (size: number) =>
      new BufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('position', blank(AXES));
    this.geometry.setAttribute('aAhead', blank(AXES));
    const sides = new Float32Array(count).map((_, index) => (index % 2 === 0 ? -1 : 1));
    const along = new Float32Array(count).map((_, index) => Math.floor(index / 2) / steps);
    this.geometry.setAttribute('aSide', new BufferAttribute(sides, 1));
    this.geometry.setAttribute('aAlong', new BufferAttribute(along, 1));
    const faces = Array.from({ length: steps }, (_, step) => 2 * step);
    this.geometry.setIndex(faces.flatMap((at) => [at, at + 1, at + 2, at + 1, at + 3, at + 2]));
    context.tracker.track(this.geometry);
    this.colour = { value: new Color(look.color) };
    const material = shaded(
      context,
      group,
      {
        uColour: this.colour,
        uCore: { value: look.corePx },
        uHalo: { value: look.haloPx },
        uHaze: { value: look.haze },
        uLevel: this.level,
        uShown: this.shown,
        uTailed: { value: Number(look.tailed ?? false) },
        uSolid: { value: Number(look.solid ?? false) },
        uPresence: presence,
      },
      { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...COVERING },
    );
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.renderOrder = look.order;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => undefined;
  }

  set brightness(level: number) {
    this.level.value = level;
    this.mesh.visible = level > 0;
  }

  tint(color: Color): void {
    this.colour.value.copy(color);
  }

  show(from: number, to: number): void {
    this.shown.value = [from, to];
  }

  draw(place: Place, closed = false): void {
    const { points, ahead } = this;
    const last = points.length - 1;
    points.forEach((point, step) => place(step / last, point));
    const position = this.geometry.getAttribute('position');
    const direction = this.geometry.getAttribute('aAhead');
    points.forEach((point, step) => {
      const before = points[step > 0 ? step - 1 : closed ? last - 1 : 0];
      const after = points[step < last ? step + 1 : closed ? 1 : last];
      ahead.subVectors(after, before).normalize();
      [2 * step, 2 * step + 1].forEach((vertex) => {
        position.setXYZ(vertex, point.x, point.y, point.z);
        direction.setXYZ(vertex, ahead.x, ahead.y, ahead.z);
      });
    });
    position.needsUpdate = true;
    direction.needsUpdate = true;
  }

  straight(from: Vector3, to: Vector3): void {
    this.draw((share, into) => into.lerpVectors(from, to, share));
  }

  circle(): this {
    this.draw((share, into) => {
      into.set(Math.cos(share * FULL_TURN), 0, Math.sin(share * FULL_TURN));
    }, true);
    return this;
  }
}
