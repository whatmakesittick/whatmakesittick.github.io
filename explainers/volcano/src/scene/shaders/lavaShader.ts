import { ROCK } from '../../theme';
import { PHOTO_GLSL, rgb } from './glsl';

export const FLOOR_GLSL = /* glsl */ `
${PHOTO_GLSL}
uniform sampler2D uFlow;
uniform sampler2D uChannels;
uniform vec4 uFlowBox;
uniform vec4 uFloor;
uniform vec4 uVents[2];
uniform float uEmbers;

struct Floor {
  vec3 tone;
  float cover;
  float glow;
  float heat;
  vec2 bump;
};

float slant(vec2 p) { return dot(p, vec2(.043, -.061)); }

struct Skin {
  float crack;
  float melt;
  float height;
};

const float TILE = .62;
const float PATCH = 1.1;

Skin skinOn(vec2 p, vec2 way, vec2 shift, float gone, vec2 dx, vec2 dy) {
  mat2 along = mat2(way.x, -way.y, way.y, way.x);
  vec2 at = (along * p - vec2(gone, 0.)) * TILE * vec2(.7, 1.15) + shift;
  vec2 ax = along * dx * TILE;
  vec2 ay = along * dy * TILE;
  vec4 crust = textureGrad(uCrust, at, ax, ay);
  return Skin(crust.r, textureGrad(uMelt, at * .8 + .3, ax, ay).r, crust.g);
}

Skin skinAt(vec2 p, float speed, vec2 dx, vec2 dy) {
  vec2 grid = p * PATCH - .5;
  vec2 low = floor(grid);
  vec2 part = smoothstep(.2, .8, grid - low);
  Skin sum = Skin(0., 0., 0.);
  for (int corner = 0; corner < 4; corner++) {
    vec2 nook = vec2(corner % 2, corner / 2);
    vec2 share = mix(1. - part, part, nook);
    float weight = share.x * share.y;
    if (weight <= 0.) continue;
    vec2 cell = low + nook;
    vec2 middle = (cell + .5) / PATCH;
    vec2 way = texture(uFlow, (middle - uFlowBox.xy) * uFlowBox.zw).ba;
    way = dot(way, way) > .01 ? normalize(way) : vec2(.8, .6);
    Skin one = skinOn(p, way, fract(cell * vec2(.37, .61)), uTime * speed, dx, dy);
    sum.crack += one.crack * weight;
    sum.melt += one.melt * weight;
    sum.height += one.height * weight;
  }
  return sum;
}

float pooled(vec4 relief, float along) {
  float brim = .08 - .1 * min(along, 8.);
  return smoothstep(.62, .36, length(relief.yz)) * smoothstep(brim + .12, brim - .06, relief.r);
}

Floor floorAt(vec2 p, vec4 relief, float pixel) {
  Floor here = Floor(vec3(0.), 0., 0., 0., vec2(0.));
  vec2 at = (p - uFlowBox.xy) * uFlowBox.zw;
  if (min(at.x, at.y) < 0. || max(at.x, at.y) > 1.) return here;
  vec4 flow = texture(uFlow, at);
  vec4 channels = texture(uChannels, at) * pooled(relief, flow.g);
  float basin = channels.a * smoothstep(-.72, -1., relief.r);
  vec4 lobes = noiseBy(vec3(p * .083, .1), pixel * .083);
  vec4 grit = noiseBy(vec3(p * .47, .6 + slant(p)), pixel * .47);
  float ragged = lobes.g - .5;
  float covered = uFloor.x;
  float hot = uFloor.y;
  float edge = covered - flow.r + (ragged * .05 + (grit.g - .5) * .022) * smoothstep(0., .04, covered);
  float fresh = smoothstep(-.002, .003, edge) * step(.001, covered) * channels.a;
  float river = mix(channels.r, channels.g, uFloor.w) * step(.02, hot);
  float spill = 0.;
  float skirt = 0.;
  for (int vent = 0; vent < 2; vent++) {
    float away = distance(p, uVents[vent].xy) + ragged * .4 + (grit.a - .5) * .5;
    spill = max(spill, uVents[vent].w * smoothstep(6., .8, flow.g + (grit.g - .5) * 1.2) * smoothstep(.25, .8, max(channels.r, channels.b)));
    skirt = max(skirt, uVents[vent].z * smoothstep(1.05, .3, away));
  }
  float live = max(max(fresh, smoothstep(.06, .2, spill)), smoothstep(.06, .25, skirt));
  if (live < 1. && basin > 0.) {
    float old = smoothstep(.25, .75, noiseBy(vec3(p * .047, .9), pixel * .047).g) * .7 + .3 * smoothstep(0., .35, noiseBy(vec3(p * .41 + lobes.ga * .3, .9 + slant(p)), pixel * .41).b);
    here.tone = ${rgb(ROCK.crustOld)} * (.27 + .26 * old + .4 * (grit.g - .5) + .2 * ragged);
  }
  here.cover = max(basin * .82, live);
  here.bump = (grit.ga - .5) * .5;
  if (live <= 0.) return here;
  float far = exp(-flow.g / 26.);
  float toe = smoothstep(.024, .0, edge) * smoothstep(.36, .62, lobes.a + (grit.g - .5) * .35) * hot;
  float stream = channels.b * smoothstep(.0, .02, edge);
  float recent = smoothstep(.3, .0, edge) * smoothstep(.48, .66, lobes.g + (grit.g - .5) * .3);
  float warm = max(river * (.35 + .62 * far), stream * (.5 + .4 * far)) * hot;
  warm = max(warm, toe * .95);
  warm = max(warm, recent * .42 * hot);
  warm = max(warm + .13 * hot, .2 * smoothstep(.62, .75, lobes.a) * step(.001, hot));
  warm = max(warm, max(spill * .98, skirt * 1.25));
  Skin skin = Skin(.16, .59, .5);
  if (pixel < .22) skin = skinAt(p, .11 * step(.5, hot), dFdx(p), dFdy(p));
  skin.height = mix(.5, skin.height, smoothstep(.07, .018, pixel));
  float open_ = smoothstep(.5, 1.02, warm + .5 * (skin.melt - .5) + .25 * (grit.g - .5));
  float cracked = skin.crack * smoothstep(.12, .6, warm) * mix(1.25, 1.6, warm);
  float flooding = mix(.52, .98, smoothstep(.35, .95, skin.melt)) + .12 * (warm - .8);
  float crusted = .12 + .78 * sqrt(clamp(cracked, 0., 1.2)) - .25 * (1. - warm);
  here.heat = mix(crusted, flooding, open_);
  here.glow = live * smoothstep(0., .06, max(max(hot, spill), skirt)) * smoothstep(.1, .3, here.heat);
  float silver = smoothstep(.25, .8, warm) * (1. - open_);
  vec3 crust = mix(${rgb(ROCK.crust)}, ${rgb(ROCK.crustOld)}, uFloor.z * .6 + .25 * lobes.a) * (.35 + .9 * skin.height);
  crust = mix(crust, vec3(.105, .088, .086) * (.5 + .9 * skin.height), silver * .8);
  here.tone = mix(here.tone, crust, live);
  here.bump = mix(here.bump, vec2(skin.height - .5) * .6, live);
  if (uEmbers > 0.) {
    vec2 bent = p + (lobes.ga - .5) * 1.4 + (grit.ga - .5) * .16;
    float plate = noiseBy(vec3(bent * .38, .47), pixel * .38).b;
    float small = noiseBy(vec3(bent * 1.3, .13), pixel * 1.3).b;
    float alive = smoothstep(.42, .8, lobes.a + .35 * far + (grit.a - .5) * .4) * live;
    float crack = max(smoothstep(.13, .02, plate), .6 * smoothstep(.1, .02, small) * smoothstep(.2, .06, pixel)) * alive;
    here.heat = mix(here.heat, .3 + .5 * uEmbers * crack, crack * (1. - here.glow));
    here.glow = max(here.glow, crack * min(1., uEmbers * 2.2) * mix(.3, 1., uNight));
  }
  return here;
}
`;
