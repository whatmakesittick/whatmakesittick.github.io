import { AdditiveBlending, Color, DoubleSide, ShaderMaterial } from 'three';

export interface PulseLook {
  readonly color: string;
  readonly halfAngleRad: number;
  readonly arc: number;
  readonly arcPower: number;
  readonly fill: number;
  readonly edge: number;
}

const VERTEX = /* glsl */ `
attribute float aFade;
varying float vFade;
varying float vAxial;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  mat3 turn = mat3(modelMatrix) * mat3(instanceMatrix);
  vNormalW = normalize(turn * position);
  vAxial = position.x;
  vFade = aFade;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uEdgeCos;
uniform float uArc;
uniform float uArcPower;
uniform float uFill;
uniform float uEdge;
varying float vFade;
varying float vAxial;
varying vec3 vWorld;
varying vec3 vNormalW;

void main() {
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = abs(dot(normalize(vNormalW), view));
  float spread = clamp((1.0 - vAxial) / max(1.0 - uEdgeCos, 1e-4), 0.0, 1.0);
  float inside = 1.0 - smoothstep(0.78, 1.0, spread);
  float arc = pow(1.0 - facing, uArcPower) * inside;
  float band = smoothstep(0.78, 0.9, spread) * (1.0 - smoothstep(0.93, 1.0, spread));
  float glow = uEdge * (uArc * arc + band) + uFill * inside;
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
        uArc: { value: look.arc },
        uArcPower: { value: look.arcPower },
        uFill: { value: look.fill },
        uEdge: { value: look.edge },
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
