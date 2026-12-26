import { Color, Mesh, PlaneGeometry } from 'three';
import type { IUniform } from 'three';
import type { PartContext, SceneGroup, Uniforms } from './context';
import { COVERING, shaded } from './context';
import { SEEN_GLSL } from './glsl';

const VERTEX = /* glsl */ `
uniform float uPixel;
uniform float uSize;
uniform float uLeast;
uniform float uNearer;
varying vec2 vAt;
void main() {
  vAt = position.xy * 2.;
  vec4 seen = modelViewMatrix * vec4(0., 0., 0., 1.);
  float size = max(uSize, uLeast * uPixel * -seen.z);
  vec4 spot = projectionMatrix * vec4(seen.xy + position.xy * size, seen.z, 1.);
  float depth = min(seen.z + uNearer * size, -.06);
  vec4 closer = projectionMatrix * vec4(seen.xy, depth, 1.);
  spot.z = closer.z / closer.w * spot.w;
  gl_Position = spot;
}
`;

const HEAD = /* glsl */ `
${SEEN_GLSL}
uniform vec3 uColour;
uniform float uLevel;
uniform float uPresence;
uniform float uTime;
uniform float uShare;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  if (r > 1.) discard;
  vec3 light = vec3(0.);
  float cover = 0.;
`;

const TAIL = /* glsl */ `
  gl_FragColor = vec4(light * seen(uLevel * uPresence), cover * min(uLevel * uPresence, 1.));
  #include <colorspace_fragment>
}
`;

export const BEACON_GLSL = /* glsl */ `
  float core = smoothstep(.36, .24, r);
  float halo = pow(1. - r, 2.6);
  light = mix(uColour, vec3(1.), exp(-r * r * 40.) * .7) * (core + halo * .55);
  cover = core;
`;

export const FLARE_GLSL = /* glsl */ `
  float core = exp(-r * r * 60.);
  float rays = exp(-abs(vAt.x) * 26.) * exp(-abs(vAt.y) * 3.4) + exp(-abs(vAt.y) * 26.) * exp(-abs(vAt.x) * 3.4);
  light = uColour * (core * .9 + rays * .34 + .16 * pow(1. - r, 3.)) * (1. - r * r);
`;

export interface GlowLook {
  readonly color: string;
  readonly leastPx: number;
  readonly size?: number;
  readonly nearer?: number;
  readonly order: number;
  readonly fragment: string;
}

export class Glow {
  readonly mesh: Mesh;
  private readonly level: IUniform<number> = { value: 1 };
  private readonly size: IUniform<number>;
  private readonly colour: IUniform<Color>;

  constructor(
    context: PartContext,
    group: SceneGroup,
    look: GlowLook,
    presence: IUniform<number>,
    extra: Uniforms = {},
  ) {
    this.size = { value: look.size ?? 0 };
    this.colour = { value: new Color(look.color) };
    const material = shaded(
      context,
      group,
      {
        uColour: this.colour,
        uLevel: this.level,
        uSize: this.size,
        uLeast: { value: look.leastPx },
        uNearer: { value: look.nearer ?? 0.5 },
        uShare: { value: 0 },
        uPresence: presence,
        ...extra,
      },
      { vertexShader: VERTEX, fragmentShader: `${HEAD}${look.fragment}${TAIL}`, ...COVERING },
    );
    this.mesh = new Mesh(context.tracker.track(new PlaneGeometry(1, 1)), material);
    this.mesh.renderOrder = look.order;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => undefined;
  }

  set brightness(level: number) {
    this.level.value = level;
    this.mesh.visible = level > 0;
  }

  set across(size: number) {
    this.size.value = size;
  }

  tint(color: Color): void {
    this.colour.value.copy(color);
  }
}
