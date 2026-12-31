import { AIR_GLSL, FIRELIGHT_GLSL, FIRE_GLSL, HAZE_GLSL, SCALE_GLSL, SEEN_GLSL } from './glsl';

export const LAVA_VERTEX = /* glsl */ `
attribute vec4 flow;
varying vec4 vFlow;
varying vec3 vAt;
varying vec3 vTurn;
void main() {
  vFlow = flow;
  vec4 world = modelMatrix * vec4(position, 1.);
  vAt = world.xyz;
  vTurn = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const LAVA_FRAGMENT = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${SEEN_GLSL}
${FIRE_GLSL}
${FIRELIGHT_GLSL}
${HAZE_GLSL}
uniform highp sampler3D uNoise;
uniform float uCooling;
uniform float uReach;
uniform float uFade;
uniform float uSpeed;
varying vec4 vFlow;
varying vec3 vAt;
varying vec3 vTurn;
const float LAP = 14.;

struct Skin {
  float glow;
  float heat;
  float rough;
  float plate;
};

Skin skinAt(vec2 at, float warm) {
  float bare = clamp(warm, 0., 1.);
  vec4 wide = texture(uNoise, vec3(at.x * .0032, at.y * .0052, .21));
  vec2 bent = at + (wide.ga - .5) * 26.;
  vec4 plates = texture(uNoise, vec3(bent.x * .0058, bent.y * .0098, .47));
  vec4 net = texture(uNoise, vec3(bent.x * .019, bent.y * .031, .83) + plates.g * .06);
  float rough = net.a * .55 + plates.a * .45;
  float width = mix(.13, .29, bare);
  float lit = smoothstep(.3, .62, rough + .25 * bare);
  float crack = (1. - smoothstep(width * .35, width, plates.b)) * mix(.35, 1., lit);
  float vein = (1. - smoothstep(width * .3, width * 1.15, net.b)) * mix(.12, .85, smoothstep(-.1, .8, warm)) * lit;
  float raft = smoothstep(.12, -.12, wide.g - bare * 1.05 + .28 + (rough - .5) * .7);
  float live = smoothstep(-1.05, -.35, warm + (rough - .5) * .6);
  Skin skin;
  skin.glow = max(max(crack, vein), raft) * live;
  skin.heat = mix(.12, .4 + .14 * smoothstep(-.7, 0., warm) + .32 * bare, skin.glow) + .34 * (rough - .5) + .16 * raft * bare;
  skin.rough = rough;
  skin.plate = plates.b;
  return skin;
}

void main() {
  float s = vFlow.x;
  float across = vFlow.z;
  float speed = uSpeed * vFlow.w * (1. - .85 * across * across) * (1. - uCooling);
  float phase = fract(uTime / LAP);
  float other = fract(phase + .5);
  float share = smoothstep(.1, .9, abs(phase * 2. - 1.));
  float far = distance(cameraPosition, vAt) / METRE;
  float rim = texture(uNoise, vec3(vAt.xz / METRE * .0075, .1)).g - .5;
  float grit = texture(uNoise, vec3(vAt.xz / METRE * .045, .6)).a - .5;
  float edge = min(1. - abs(across), min((uReach - s) / 60., s / 30.)) + rim * .75 + grit * .16;
  float cover = clamp((edge - .12) / max(fwidth(edge), .001) + .5, 0., 1.);
  if (cover < .1) discard;
  float warm = exp(-s / uFade) * (1. - .35 * across * across) - uCooling * 1.15 + rim * .3;
  float bare = clamp(warm, 0., 1.);
  Skin a = skinAt(vec2(s - speed * (phase - .5) * LAP, vFlow.y), warm);
  Skin b = skinAt(vec2(s - speed * (other - .5) * LAP + 137., vFlow.y + 61.), warm);
  Skin look = Skin(mix(a.glow, b.glow, share), mix(a.heat, b.heat, share), mix(a.rough, b.rough, share), mix(a.plate, b.plate, share));
  float shore = smoothstep(.3, .12, edge) * smoothstep(.45, .8, look.rough + .2 * bare) * smoothstep(-.9, -.2, warm);
  float glow = max(max(look.glow, shore * .8), bare * .5);
  float heat = max(look.heat, shore * .6);
  vec3 n = normalize(vTurn + vec3(look.rough - .5, 0., look.plate - .5) * .7 + vec3(grit, 0., -grit) * .5);
  vec3 way = normalize(cameraPosition - vAt);
  float sheen = pow(1. - max(dot(n, way), 0.), 3.);
  vec3 crust = mix(vec3(.022, .021, .024), vec3(.05, .043, .045), look.rough) * (.6 + .8 * smoothstep(.0, .4, look.plate));
  vec3 light = crust * (uSunTone * max(dot(n, uSun), 0.) + mix(uEarthTone, uSkyTone, .5 + .5 * n.y));
  light += uSkyTone * (sheen * .09 + .03) * (.4 + 1.6 * bare);
  light += crust * fireOn(vAt / METRE, n, .25) * 5.;
  vec3 tone = seen(hazed(light, far));
  vec3 fire = fireTone(heat * mix(.86, 1.1, uNight));
  fire = mix(seen(uHazeTone), fire, exp(-far / uHazeM));
  gl_FragColor = vec4(mix(tone, fire, clamp(glow, 0., 1.)), cover);
}
`;
