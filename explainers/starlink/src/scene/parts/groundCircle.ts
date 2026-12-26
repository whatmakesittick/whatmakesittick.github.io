import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three';
import type { IUniform } from 'three';
import { FULL_TURN } from '@core/math';
import { EARTH_RADIUS } from '../../model/scale';
import { LAYERS, LINE_LIFT } from '../constants';
import { GLOWING, shaded } from './context';
import type { PartContext, SceneGroup } from './context';
import { SEEN_GLSL, f } from './glsl';

const GRID = { rings: 24, sectors: 96, reach: 1.12 } as const;
const AXES = 3;

const VERTEX = /* glsl */ `
uniform float uAngle;
uniform float uLift;
varying float vReach;
void main() {
  vReach = position.y;
  float angle = uAngle * vReach;
  vec3 out3 = vec3(position.x * sin(angle), cos(angle), position.z * sin(angle));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(out3 * (${f(EARTH_RADIUS)} + uLift), 1.);
}
`;

const FRAGMENT = /* glsl */ `
${SEEN_GLSL}
uniform vec3 uColour;
uniform float uLevel;
uniform float uPresence;
varying float vReach;
void main() {
  float away = abs(vReach - 1.) / max(fwidth(vReach), 1e-5);
  float line = 1. - smoothstep(.7, 1.7, away);
  float halo = exp(-away * away / 26.) * .3;
  float inside = step(vReach, 1.) * (.04 + .17 * pow(vReach, 6.));
  gl_FragColor = vec4(uColour * seen((line + halo + inside) * uLevel * uPresence), 1.);
  #include <colorspace_fragment>
}
`;

function discGeometry(): BufferGeometry {
  const { rings, sectors, reach } = GRID;
  const spots = Array.from({ length: (rings + 1) * (sectors + 1) }, (_, index) => {
    const turn = ((index % (sectors + 1)) / sectors) * FULL_TURN;
    const ring = Math.floor(index / (sectors + 1)) / rings;
    return [Math.cos(turn), ring * reach, Math.sin(turn)];
  });
  const faces = Array.from({ length: rings * sectors }, (_, index) => {
    const at = Math.floor(index / sectors) * (sectors + 1) + (index % sectors);
    const above = at + sectors + 1;
    return [at, at + 1, above, above, at + 1, above + 1];
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(spots.flat()), AXES));
  geometry.setIndex(faces.flat());
  return geometry;
}

export class GroundCircle {
  readonly mesh: Mesh;
  private readonly spread: IUniform<number> = { value: 0.1 };
  private readonly rise: IUniform<number> = { value: LINE_LIFT };
  private readonly level: IUniform<number> = { value: 1 };

  constructor(context: PartContext, group: SceneGroup, color: string, presence: IUniform<number>) {
    const material = shaded(
      context,
      group,
      {
        uColour: { value: new Color(color) },
        uAngle: this.spread,
        uLift: this.rise,
        uLevel: this.level,
        uPresence: presence,
      },
      { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...GLOWING },
    );
    this.mesh = new Mesh(context.tracker.track(discGeometry()), material);
    this.mesh.renderOrder = LAYERS.circles;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => undefined;
  }

  set angle(radians: number) {
    this.spread.value = radians;
  }

  set lift(units: number) {
    this.rise.value = units;
  }

  set brightness(level: number) {
    this.level.value = level;
    this.mesh.visible = level > 0;
  }
}
