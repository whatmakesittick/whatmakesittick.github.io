import { AdditiveBlending, Color, DoubleSide, ShaderMaterial } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';

export interface PulseLook {
  readonly color: string;
  readonly halfAngleRad: number;
  readonly fill: number;
  readonly rim: number;
  readonly ring: number;
  readonly speck: number;
}

const DIGITS = 3;
const SPECK_CELL_M = 0.75;
const SPECK_RADIUS_SHARE = 0.16;
const SPECK_SHARE = 0.5;

const VERTEX = /* glsl */ `
attribute float aFade;
varying float vFade;
varying float vAxial;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * position);
  vAxial = position.x;
  vFade = aFade;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uEdgeCos;
uniform float uFill;
uniform float uRim;
uniform float uRing;
uniform float uSpeck;
varying float vFade;
varying float vAxial;
varying vec3 vWorld;
varying vec3 vNormalW;

const float SPECK_CELL = ${glslFloat(SPECK_CELL_M, DIGITS)};
const float SPECK_RADIUS = ${glslFloat(SPECK_CELL_M * SPECK_RADIUS_SHARE, DIGITS)};
const float SPECK_SHARE = ${glslFloat(SPECK_SHARE, DIGITS)};

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float speckAt(vec3 world) {
  vec3 cell = floor(world / SPECK_CELL);
  vec3 random = hash33(cell);
  vec3 centre = (cell + 0.2 + 0.6 * random) * SPECK_CELL;
  float near = 1.0 - smoothstep(0.0, SPECK_RADIUS, length(world - centre));
  return near * step(1.0 - SPECK_SHARE, random.x) * (0.5 + random.y);
}

void main() {
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = abs(dot(normalize(vNormalW), view));
  float spread = clamp((1.0 - vAxial) / max(1.0 - uEdgeCos, 1e-4), 0.0, 1.0);
  float beam = exp(-spread * spread * 3.0) * (1.0 - smoothstep(0.6, 1.0, spread));
  float edge = smoothstep(0.35, 0.8, spread) * (1.0 - smoothstep(0.8, 1.0, spread));
  float crest = pow(1.0 - facing, 3.0);
  float glow = beam * (uFill + uRim * crest) + uRing * edge * (0.45 + crest) + uSpeck * beam * speckAt(vWorld);
  float alpha = clamp(vFade * glow, 0.0, 1.0);
  gl_FragColor = vec4(uColor * alpha, alpha);
}
`;

export class PulseMaterial extends ShaderMaterial {
  constructor(look: PulseLook) {
    super({
      uniforms: {
        uColor: { value: new Color(look.color) },
        uEdgeCos: { value: Math.cos(look.halfAngleRad) },
        uFill: { value: look.fill },
        uRim: { value: look.rim },
        uRing: { value: look.ring },
        uSpeck: { value: look.speck },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
  }
}
