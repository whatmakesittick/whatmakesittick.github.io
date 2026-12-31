import { CRATER } from '../../model';
import { ROCK } from '../../theme';
import { f, rgb } from './glsl';

export const FLOOR_GLSL = /* glsl */ `
uniform sampler2D uFlow;
uniform sampler2D uChannels;
uniform vec4 uFlowBox;
uniform vec4 uFloor;
uniform vec4 uVents[2];

struct Skin {
  float glow;
  float heat;
  float rough;
  float plate;
};

struct Floor {
  vec3 tone;
  float cover;
  float glow;
  float heat;
};

Skin skinAt(vec2 at, float warm) {
  float bare = clamp(warm, 0., 1.);
  vec4 wide = texture(uNoise, vec3(at * .0036, .21));
  vec2 bent = at + (wide.ga - .5) * 26.;
  vec4 plates = texture(uNoise, vec3(bent * .0068, .47));
  vec4 net = texture(uNoise, vec3(bent * .023, .83) + plates.g * .06);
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

Skin flowing(vec2 at, vec2 way, float speed, float warm) {
  float phase = fract(uTime / 14.);
  float other = fract(phase + .5);
  float share = smoothstep(.1, .9, abs(phase * 2. - 1.));
  Skin a = skinAt(at - way * speed * (phase - .5) * 14., warm);
  Skin b = skinAt(at - way * speed * (other - .5) * 14. + vec2(137., 61.), warm);
  return Skin(mix(a.glow, b.glow, share), mix(a.heat, b.heat, share), mix(a.rough, b.rough, share), mix(a.plate, b.plate, share));
}

Floor floorAt(vec2 p, float high, float pixel) {
  Floor here = Floor(vec3(0.), 0., 0., 0.);
  vec2 at = (p - uFlowBox.xy) * uFlowBox.zw;
  if (min(at.x, at.y) < 0. || max(at.x, at.y) > 1.) return here;
  vec4 flow = texture(uFlow, at);
  vec4 channels = texture(uChannels, at);
  vec2 aside = p - ${`vec2(${f(CRATER.x)}, ${f(CRATER.z)})`};
  float basin = channels.a * smoothstep(-.72, -1., high);
  float ragged = texture(uNoise, vec3(p * .11, .1)).g - .5;
  float grit = texture(uNoise, vec3(p * .9, .6)).a - .5;
  float covered = uFloor.x;
  float edge = (covered - flow.r) + (ragged * .05 + grit * .02) * smoothstep(0., .04, covered);
  float fresh = smoothstep(-.004, .004, edge) * step(.001, covered) * channels.a;
  float channel = mix(channels.r, channels.g, uFloor.w) * step(.02, uFloor.y);
  float spill = 0.;
  float skirt = 0.;
  for (int vent = 0; vent < 2; vent++) {
    float away = distance(p, uVents[vent].xy);
    spill = max(spill, uVents[vent].w * smoothstep(5.5, 1., flow.g) * max(channels.r, channels.b * .6));
    skirt = max(skirt, uVents[vent].z * smoothstep(1., .25, away + ragged * .5));
  }
  float heat = uFloor.y;
  float toe = smoothstep(.05, 0., edge) * heat;
  float warm = channel * exp(-flow.g / 30.) * 1.3 * heat + toe * .5 - .62 - (1. - heat) * .75 + ragged * .5;
  warm = max(warm, spill * 1.2 - .1);
  warm = max(warm, skirt * 1.25 - .15);
  float live = max(max(fresh, smoothstep(.1, .3, spill)), smoothstep(.08, .3, skirt));
  vec2 way = flow.ba;
  Skin skin = flowing(p * 100., way, 9. * max(channel, spill) * step(.5, heat) + 1., warm);
  vec4 patch_ = texture(uNoise, vec3(p * .047, .9));
  float old = smoothstep(.25, .75, patch_.g) * .7 + .3 * smoothstep(0., .35, texture(uNoise, vec3(p * .41 + patch_.ga * .3, .9)).b);
  vec3 aged = mix(${rgb(ROCK.crust)}, ${rgb(ROCK.crustOld)}, uFloor.z * .8 + .2 * skin.rough);
  here.tone = mix(${rgb(ROCK.crustOld)} * (.45 + .4 * old + .5 * ragged), aged * (.6 + .8 * smoothstep(0., .4, skin.plate)), live);
  here.cover = max(basin * .82, live);
  here.glow = clamp(max(skin.glow, clamp(warm, 0., 1.) * .5), 0., 1.) * live * smoothstep(0., .05, max(max(heat, spill), skirt));
  here.heat = skin.heat;
  return here;
}
`;
