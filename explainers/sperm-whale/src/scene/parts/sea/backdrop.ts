import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import type { Camera } from 'three';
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

vec4 ceiling(vec3 dir) {
  float rise = max(-uCameraDepthY, 0.5);
  float reach = rise / max(dir.y, 0.02);
  vec2 hit = cameraPosition.xz + dir.xz * reach;
  float window = smoothstep(0.62, 0.7, dir.y);
  float ripple = causticAt(hit * 0.6);
  float soft = causticAt(hit * 0.21 + 3.1);
  vec3 sky = mix(uWaterUp * 0.95, uWaterUp * 0.8 + uSunColor * 0.35, 0.3 + 0.4 * ripple);
  vec3 mirror = mix(uWaterSide, uWaterUp, 0.4 + 0.25 * soft) * (0.85 + 0.3 * ripple);
  vec3 surface = mix(mirror, sky, window);
  float seen = exp(-reach * uExtinction * 0.8) * uSurface * smoothstep(0.0, 0.12, dir.y);
  return vec4(surface, seen);
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 color = waterColor(dir);
  if (uSurface > 0.0 && dir.y > 0.0) {
    vec4 surface = ceiling(dir);
    color = mix(color, surface.rgb, surface.a);
  }
  float sun = max(dot(dir, uSunDir), 0.0);
  color += uSunColor * (pow(sun, 24.0) * 0.6 + pow(sun, 4.0) * 0.12) * uShafts;
  color += uSunColor * shaftPattern(dir) * uShafts * 0.5;
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class SeaBackdrop {
  readonly mesh: Mesh;

  constructor(context: PartContext, light: WaterLight) {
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
    this.mesh.onBeforeRender = (_renderer, _scene, camera: Camera) => {
      this.mesh.position.copy(camera.position);
      this.mesh.updateMatrixWorld();
    };
  }
}
