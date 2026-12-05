import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import type { Camera, Scene } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '../context';
import type { PartContext } from '../context';
import { WATER_LIGHT_GLSL } from './waterLight';
import type { WaterLight } from './waterLight';

const RADIUS_M = 400;
const WIDTH_SEGMENTS = 32;
const HEIGHT_SEGMENTS = 20;
const BACKDROP_ORDER = -10;

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  gl_Position.z = gl_Position.w;
}
`;

const FRAGMENT = /* glsl */ `
${WATER_LIGHT_GLSL}
varying vec3 vDir;

vec3 underwater(vec3 dir) {
  vec3 color = waterColor(dir);
  float sun = max(dot(dir, uSunDir), 0.0);
  color += uSunColor * (pow(sun, 24.0) * 0.5 + pow(sun, 4.0) * 0.1) * uShafts;
  return color + uSunColor * shaftPattern(dir) * uShafts * 0.45;
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 color = underwater(dir);
  if (uAbove > 0.0) {
    vec3 deep = waterColor(refract(dir, vec3(0.0, 1.0, 0.0), 0.75)) * 0.7;
    vec3 sky = dir.y > 0.0 ? skyColor(dir) : mix(uSkyHaze, deep, smoothstep(0.0, -0.06, dir.y));
    color = mix(color, sky, uAbove);
  }
  gl_FragColor = vec4(color * vignetteAt(dir), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class SeaBackdrop {
  readonly mesh: Mesh;

  constructor(
    context: PartContext,
    light: WaterLight,
    onCamera: (camera: Camera, scene: Scene) => void,
  ) {
    const material = registered(
      context,
      UNDIMMED_GROUP,
      new ShaderMaterial({
        uniforms: { ...light.uniforms },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: BackSide,
        depthWrite: false,
      }),
    );
    const geometry = context.tracker.track(
      new SphereGeometry(RADIUS_M, WIDTH_SEGMENTS, HEIGHT_SEGMENTS),
    );
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = BACKDROP_ORDER;
    this.mesh.onBeforeRender = (_renderer, scene: Scene, camera: Camera) => {
      this.mesh.position.copy(camera.position);
      this.mesh.updateMatrixWorld();
      onCamera(camera, scene);
    };
  }
}
