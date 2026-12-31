import { ROCK } from '../../theme';
import { f, rgb } from './glsl';

const LAP_S = 9;

export const FLOOR_GLSL = /* glsl */ `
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

struct Skin {
  float rope;
  float grain;
  vec2 bump;
};

float slant(vec2 p) { return dot(p, vec2(.043, -.061)); }

Skin skinAt(vec2 at, vec2 way, float close, float pixel) {
  float over = slant(at);
  vec4 bend = noiseBy(vec3(at * .19, .31), pixel * .19);
  vec2 q = at + (bend.ga - .5) * .5;
  float step_ = pixel * .55;
  vec4 rope = noiseBy(vec3((q + way * .05) * .55, .13 + over), step_);
  rope = .5 * (rope + noiseBy(vec3((q - way * .05) * .55, .13 + over), step_));
  vec4 grain = close > 0. ? noiseBy(vec3(q * 2.3 + rope.ga * .2, .71 + over), pixel * 2.3) : vec4(.5);
  float closer = smoothstep(.03, .008, pixel);
  if (closer > 0.) grain = mix(grain, .5 * grain + .5 * noiseBy(vec3(q * 8.1 + grain.ga * .1, .37), pixel * 8.1), closer);
  return Skin(clamp((rope.g * .5 + rope.a * .5 - .5) * 2.8 + .5, 0., 1.), mix(.5, grain.g * .5 + grain.a * .5, close), (rope.ga - .5) * 1.5 + (grain.ga - .5) * 1.1 * close);
}

Skin flowing(vec2 p, vec2 way, float speed, float close, float pixel) {
  if (speed < .004) return skinAt(p, way, close, pixel);
  float phase = fract(uTime / ${f(LAP_S)});
  float other = fract(phase + .5);
  float share = smoothstep(.1, .9, abs(phase * 2. - 1.));
  Skin a = skinAt(p - way * speed * (phase - .5) * ${f(LAP_S)}, way, close, pixel);
  Skin b = skinAt(p - way * speed * (other - .5) * ${f(LAP_S)} + vec2(1.37, .61), way, close, pixel);
  return Skin(mix(a.rope, b.rope, share), mix(a.grain, b.grain, share), mix(a.bump, b.bump, share));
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
  float speed = .16 * max(river * far, spill) * step(.5, hot) + .03 * stream * hot;
  Skin skin = flowing(p, flow.ba, speed, smoothstep(.11, .03, pixel), pixel);
  float skinned = skin.rope * .8 + skin.grain * .3 - .06;
  float bare = warm - skinned * 1.02;
  float glow = smoothstep(-.1, .1, bare);
  float heat = .3 + .42 * smoothstep(-.1, .4, bare) + .4 * smoothstep(.2, 1., warm) * (.95 - skin.rope) + .3 * (.5 - skin.grain);
  float pond = smoothstep(.5, .6, lobes.a * .5 + lobes.r * .5) * smoothstep(4., 9., flow.g) * smoothstep(.2, .5, warm) * smoothstep(1.2, .8, warm);
  if (pond > .01) {
    float plate = noiseBy(vec3((p + (lobes.ga - .5) * 3. + (grit.ga - .5) * .5) * .38, .47), pixel * .38).b;
    float crack = smoothstep(.16, .02, plate + (skin.grain - .5) * .1);
    glow = mix(glow, crack, pond);
    heat = mix(heat, .42 + .4 * crack * skin.rope, pond);
  }
  float seen_ = smoothstep(.2, .06, pixel);
  vec3 crust = mix(${rgb(ROCK.crust)}, ${rgb(ROCK.crustOld)}, uFloor.z * .75 + .25 * skin.rope) * (.45 + mix(.25, .5 * skin.rope, seen_) + .7 * skin.grain + .35 * lobes.a * (1.2 - seen_));
  crust = mix(crust, vec3(.16, .115, .105), .55 * smoothstep(.35, 1., warm));
  here.tone = mix(here.tone, crust, live);
  here.bump = mix(here.bump, skin.bump, live);
  here.glow = clamp(glow, 0., 1.) * live * smoothstep(0., .06, max(max(hot, spill), skirt));
  here.heat = heat;
  if (uEmbers > 0.) {
    vec2 bent = p + (lobes.ga - .5) * 1.4 + (grit.ga - .5) * .16;
    float plate = noiseBy(vec3(bent * .38, .47), pixel * .38).b;
    float small = noiseBy(vec3(bent * 1.3, .13), pixel * 1.3).b;
    float open_ = smoothstep(.42, .8, lobes.a + .35 * far + (grit.a - .5) * .4) * live;
    float crack = max(smoothstep(.13, .02, plate), .6 * smoothstep(.1, .02, small) * smoothstep(.2, .06, pixel)) * open_;
    here.heat = mix(here.heat, .24 + .42 * uEmbers * crack, crack * (1. - here.glow));
    here.glow = max(here.glow, crack * min(1., uEmbers * 2.2) * mix(.3, 1., uNight));
  }
  return here;
}
`;
