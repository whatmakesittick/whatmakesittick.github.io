import { MOON_RADIUS_KM } from '../../model/scale';
import { AIR_GLSL } from './air';
import { CLOUD_KM, EARTH_GLSL, NOISE_GLSL, SITE_GLSL } from './earth';
import { DITHER_GLSL, OUTPUT_GLSL, f } from './glsl';
import { SEA_GLSL } from './sea';
import { MOUND } from '../constants';
import { SHADE_GLSL } from './shade';

export const BAND_TILT = 1.05;

export const DOME_VERTEX = /* glsl */ `
varying vec3 vRay;
uniform mat4 uUnproject;
uniform mat4 uCameraWorld;
void main() {
  gl_Position = vec4(position.xy, 1., 1.);
  vec4 view = uUnproject * vec4(position.xy, 1., 1.);
  vRay = (uCameraWorld * vec4(view.xyz / view.w, 0.)).xyz;
}
`;

export const MOON_GLSL = /* glsl */ `
uniform sampler2D uMoonColour;
uniform sampler2D uMoonRelief;
uniform vec3 uMoon;
uniform vec3 uMoonFace;
uniform vec3 uMoonNorth;
uniform float uMoonKm;
uniform float uMoonReady;
uniform float uReliefKm;
const float MOON_R = ${f(MOON_RADIUS_KM)};

vec2 moonMap(vec3 n) {
  vec3 east = cross(uMoonNorth, uMoonFace);
  return vec2(atan(dot(n, east), dot(n, uMoonFace)) * .1591549 + .5, -asin(clamp(dot(n, uMoonNorth), -1., 1.)) * .3183099 + .5);
}
float moonHeight(vec2 at, float lod) { return textureLod(uMoonRelief, at, lod).r * uReliefKm; }

vec3 moonLit(vec3 n, vec3 toEye, vec3 sun, vec3 earthward, float light, float km) {
  vec2 at = moonMap(n);
  float texel = ${f(10917 / 1440)};
  float lod = max(log2(km / texel), 0.);
  float reach = max(km, texel) * .9;
  vec3 east = normalize(cross(uMoonNorth, n));
  vec3 north = cross(n, east);
  float squeeze = max(sqrt(1. - pow(dot(n, uMoonNorth), 2.)), .1);
  vec2 step_ = vec2(reach / (10917. * squeeze), reach / 5458.);
  float dx = moonHeight(at + vec2(step_.x, 0.), lod) - moonHeight(at - vec2(step_.x, 0.), lod);
  float dy = moonHeight(at + vec2(0., step_.y), lod) - moonHeight(at - vec2(0., step_.y), lod);
  vec3 slope = (east * dx - north * dy) / (2. * reach);
  vec4 pits = noiseLod(n * 7.3, log2(max(km * ${f((64 * 7.3) / MOON_RADIUS_KM)}, 1e-3)));
  vec3 bent = normalize(n - slope * 2.1 + (pits.rgb - .5) * .16);
  float mu0 = dot(bent, sun);
  float flat_ = dot(n, sun);
  float mu = max(dot(n, toEye), .04);
  float lit = max(mu0, 0.) * smoothstep(-.10, .05, flat_);
  float dusty = lit / (lit + mu) * 1.35 + lit * .25;
  vec3 tone = pow(textureLod(uMoonColour, at, max(lod - .5, 0.)).rgb, vec3(1.15));
  tone *= .86 + .3 * pits.a;
  vec3 shine = vec3(.35, .5, .75) * (.018 + .034 * max(dot(bent, earthward), 0.));
  return tone * (light * .3183 * dusty * vec3(1., .975, .94) * 1.5 + shine);
}
`;

export const DOME_FRAGMENT = /* glsl */ `
varying vec3 vRay;
const float MOUND_M = ${f(MOUND.height)};
uniform mat3 uToGlobe;
uniform vec3 uGlare;
uniform float uMoonShine;
uniform float uStars;
uniform mat3 uSpace;
const vec3 MOONLIGHT = vec3(.36, .52, .9);
uniform float uPixel;
uniform float uNearPad;
uniform float uOpenSea;
uniform float uTime;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uSkyGlow;
uniform vec3 uGlowWay;
uniform vec3 uGoldSun;
uniform vec3 uGoldSky;
${AIR_GLSL}
${NOISE_GLSL}
${EARTH_GLSL}
${SITE_GLSL}
${SHADE_GLSL}
${MOON_GLSL}
${DITHER_GLSL}

${SEA_GLSL}

vec3 milkyWay(vec3 d) {
  vec3 s = d * uSpace;
  float rise = dot(s, vec3(0., ${f(Math.cos(BAND_TILT))}, ${f(Math.sin(BAND_TILT))}));
  float band = exp(-rise * rise * 26.);
  vec4 wide = noiseLod(s * .7 + .2, 0.);
  vec4 fine = noiseLod(s * 2.6 + wide.rgb * .2, 0.);
  float dust = smoothstep(.42, .7, wide.g * .6 + fine.r * .5) * exp(-rise * rise * 130.);
  float glow = band * (.35 + 1.1 * smoothstep(.3, .75, wide.r * .65 + fine.g * .45));
  return mix(vec3(.62, .74, 1.), vec3(1., .86, .72), fine.a) * glow * (1. - .8 * dust) * .0125;
}

void main() {
  vec3 d = normalize(vRay);
  float h = max(uHeightKm + dot(cameraPosition, uUp) * .001, .002);
  float mu = dot(d, uUp);
  float across = length(cross(d, uUp));
  float sunUp = dot(uSun, uUp);
  float ahead = dot(d, uSun);
  float r = R_KM + h;
  vec2 ground = shellHits(h, mu, across, 0.);
  bool lands = ground.x > 0. && ground.y >= ground.x;
  vec2 top = shellHits(h, mu, across, TOP_KM);
  bool inAir = top.y > max(top.x, 0.);

  vec3 behind = vec3(0.);
  float disc = smoothstep(.99998, .9999893, ahead);
  behind += vec3(1., .96, .9) * disc * 90.;

#ifndef LAUNCH_SKY
  if (uStars > 0.) behind += milkyWay(d) * uStars;
  float moonAcross = uMoonKm * length(cross(d, uMoon));
  float moonAlong = uMoonKm * dot(d, uMoon);
  float moonPixel = uMoonKm * uPixel;
  float moonHere = moonAlong > 0. ? 1. - smoothstep(MOON_R - moonPixel, MOON_R + moonPixel * .5, moonAcross) : 0.;
  vec3 moon = vec3(0.);
  if (moonHere > 0.) {
    float inside = min(moonAcross, MOON_R * .99995);
    float t = moonAlong - sqrt((MOON_R - inside) * (MOON_R + inside));
    vec3 n = normalize(d * t - uMoon * uMoonKm);
    moon = moonLit(n, -d, uSun, -uUp, uSunLight, moonPixel / max(-dot(n, d), .15)) * uMoonReady;
  }
  bool moonFirst = moonHere > 0. && moonAlong < (lands ? ground.x : r);
  if (!moonFirst) behind = mix(behind, moon, moonHere);
#endif

  vec3 colour = lands ? vec3(0.) : behind;
  if (inAir) {
    float from = max(top.x, 0.);
    float to = lands ? ground.x : top.y;
    float hh = h;
    float mm = mu;
    float su = sunUp;
    if (h > TOP_KM) {
      hh = TOP_KM;
      float sine = min(r * across / (R_KM + TOP_KM), 1.);
      mm = -sqrt(1. - sine * sine);
      su = (r * sunUp + from * ahead) / (R_KM + TOP_KM);
      to -= from;
    }
    float start = h > TOP_KM ? 0. : from;
    if (lands) {
      vec3 n = normalize(uUp * r + d * ground.x);
      vec3 g = uToGlobe * n;
      float mus = dot(n, uSun);
      float facing = max(dot(-d, n), .001);
      float km = ground.x * uPixel / sqrt(facing);
      vec3 sunIn = throughAir(.0, mus) * uSunLight * uGoldSun;
      vec3 fill = skyFill(mus) * uSunLight * 1.1;
      vec2 at = mapAt(g);
      vec2 coast = coastAt(at, km);
      float edge = clamp(km * .06, .06, .5);
      float land = smoothstep(.5 - edge, .5 + edge, coast.r);
      float shallow = coast.g * coast.g;
      vec4 broad = noiseLod(g * 3.1, lodOf(km, 3.1));
      vec4 fine = noiseLod(g * 41., lodOf(km, 41.));
      vec4 tiny = noiseLod(g * 460., lodOf(km, 460.));
      vec3 biome = textureLod(uBiomes, at, max(log2(km * .0128), 0.)).rgb;
      vec3 soil = biome * (.5 + .5 * broad.r + .45 * (fine.g - .5) + .35 * (tiny.r - .5));
      vec3 calm = biome * (.62 + .5 * broad.r + .12 * (fine.g - .5));
      vec3 seaBody = SEA_DEEP * (.75 + .5 * broad.g) + SEA_SHALLOW * shallow * .55;
      vec3 bent = normalize(n + (uUp * 0. + (tiny.rgb - .5)) * .06 * smoothstep(6., .5, km));
      vec3 surface = mix(seaLit(seaBody, bent, d, sunIn, fill, .78, .8 + .5 * fine.r), soil * (sunIn * max(mus, 0.) + fill) * .3183, land);
#ifndef LAUNCH_SKY
      float dark = smoothstep(.05, -.12, mus);
      if (dark > 0.) {
        float lamps = textureLod(uCities, at, max(log2(km * ${f(2048 / 40074)}), 0.)).r;
        if (lamps > .004) surface += cityLights(g, lamps, fine, km) * dark;
        float moonUp = max(dot(n, uMoon), 0.) * uMoonShine;
        surface += dark * (vec3(.003, .006, .013) + MOONLIGHT * moonUp * mix(vec3(.028, .035, .045), .012 + mix(vec3(dot(calm, vec3(.33))), calm, .45) * .36, land));
        surface += MOONLIGHT * uMoonShine * dark * (1. - land) * pow(max(dot(reflect(d, n), uMoon), 0.), 22.) * .3;
      }
      if (uOpenSea > 0. && ground.x < 160.) {
        vec2 m = (cameraPosition + d * ground.x * 1000.).xz - uPadAt;
        float unit = ground.x * 1000. * uPixel / sqrt(max(facing, .02));
        surface = mix(surface, openSea(m, swellAt(m, unit), d, sunIn, fill, unit), uOpenSea);
      }
#endif
      if (uNearPad > 0. && ground.x < 90.) {
        vec3 spot = cameraPosition + d * ground.x * 1000.;
        vec2 m = spot.xz - uPadAt;
        float unit = ground.x * 1000. * uPixel / sqrt(max(facing, .02));
        float here = uNearPad * smoothstep(80000., 30000., length(m));
        if (here > 0.) {
          Land site;
          vec3 bumps;
          for (int i = 2; i >= 0; i--) {
            site = landAt(m + vec2(i == 1, i == 2) * (unit * .7 + 1.5), unit);
            bumps[i] = site.bump;
          }
          vec2 slope = bumps.yz - bumps.x;
          vec3 bump = normalize(vec3(-slope.x, .55 + unit * .06, -slope.y));
          float shade = siteShade(vec3(m.x, -MOUND_M, m.y), unit);
          vec3 wave = swellAt(m, unit);
          float lit = max(dot(bump, uSun), 0.) * shade;
          vec3 dry = site.tone * (sunIn * lit + fill * (.75 + .25 * shade)) * .3183 * 1.25;
          vec3 wet = seaLit(site.tone * 1.6, wave, d, sunIn * shade, fill, .7, .9);
          surface = mix(surface, mix(dry, wet, site.water), here);
        }
      }
      colour = surface;
    }
    float deck = 0.;
    vec3 deckLight = vec3(0.);
    float deckFar = 0.;
    vec2 layer = shellHits(h, mu, across, ${f(CLOUD_KM)});
    if (layer.y >= layer.x) {
      deckFar = h > ${f(CLOUD_KM)} ? layer.x : layer.y;
      if (deckFar > 0. && (!lands || deckFar < ground.x)) {
        vec3 n = normalize(uUp * r + d * deckFar);
        vec3 g = uToGlobe * n;
        float mus = dot(n, uSun);
        float facing = max(abs(dot(d, n)), .004);
        float km = max(deckFar * uPixel / sqrt(facing), .004);
        Weather sky = weatherAt(g, km);
        vec3 toSun = uToGlobe * normalize(uSun - n * mus + 1e-4);
        float reach = clamp(km * 1.6, .35, 45.) / R_KM;
        sky.cover += .09 * smoothstep(14., 40., h) * (1. - smoothstep(400., 3000., h));
        vec2 thickness;
        for (int i = 0; i < 2; i++) thickness[i] = cloudThick(sky, g, toSun * (reach * float(i)), km);
        float thick = thickness.x;
        float beyond = thickness.y;
        float cover = smoothstep(.06, .5, thick) * mix(.55, 1., smoothstep(400., 3000., h)) ;
        float relief = clamp((thick - beyond) * 1.5, -.75, .9);
        float low = 1. - clamp(mus * 1.8, 0., 1.);
        vec3 warm = throughAir(${f(CLOUD_KM + 1)}, mus + .03) * uSunLight * uGoldSun;
        float shadeSide = h < ${f(CLOUD_KM)} ? .5 + .5 * pow(max(ahead, 0.), 4.) * (1. - .7 * cover) : 1.;
        float graze = sqrt(max(mus + .05, 0.));
        deckLight = CLOUD_LIT * .3183 * (warm * graze * (.72 + relief * (.5 + low * .8)) * shadeSide * 1.15 + skyFill(mus) * uSunLight * 1.9);
        float moonOver = max(dot(n, uMoon), 0.) * uMoonShine;
        float darkness = smoothstep(.05, -.12, mus);
        float bright = smoothstep(14., 34., h) * smoothstep(.02, .16, sunUp);
        deckLight = mix(deckLight, dot(deckLight, vec3(.34)) * vec3(1.04, 1.06, 1.1) * 1.1, bright * .85);
        deckLight *= 1. + uEvening * vec3(1.3, .85, .55) * (h < ${f(CLOUD_KM)} ? .45 : 1.);
        deckLight += (vec3(.006, .010, .020) + MOONLIGHT * moonOver * .26 * (.8 + relief)) * darkness;
        deck = cover * .93;
        if (lands) colour *= 1. - .38 * smoothstep(.05, .5, beyond) * smoothstep(0., .3, mus);
      }
    }
    AirLight air = AirLight(vec3(0.), vec3(1.));
    AirLight near = air;
    bool cloudy = deck > .004 && !lands;
    for (int i = cloudy ? 0 : 1; i < 2; i++) {
      near = air;
      air = airAlong(hh, mm, su, ahead, start, i == 0 ? deckFar : to);
    }
    air.glow *= mix(vec3(1.), uGoldSky, exp(-max(mu, 0.) * 5.)) * mix(1., mix(.82, .5, smoothstep(.02, .32, -mu - .0) * float(lands)), smoothstep(12., 80., h));
#ifndef LAUNCH_SKY
    float azure = smoothstep(14., 34., h) * smoothstep(.02, .16, sunUp) * (1. - smoothstep(600., 6000., h));
    if (azure > 0.) {
      float level_ = dot(air.glow, vec3(.3, .42, .28));
      float close = lands ? smoothstep(.06, .4, -mu) : 0.;
      vec3 clean = level_ * mix(vec3(.42, .90, 1.75), vec3(.26, .74, 1.5), close) * mix(1., .55, close);
      air.glow = mix(air.glow, clean, azure * .88);
    }
#endif
    if (!lands) air.glow = mix(air.glow, eveningSky(max(mu, 0.), .5 + .5 * dot(d, uGlowWay)), uEvening * .85);
    if (cloudy) {
      colour = mix(colour * air.through + air.glow, deckLight * near.through + near.glow, deck);
    } else {
      colour = mix(colour, deckLight, deck) * air.through + air.glow;
    }
  }
  if (lands) colour = mix(colour, hazeAt(d) * .9, uEvening * .6 * (1. - exp(-ground.x * .09)) * smoothstep(1.5, .2, h));
  if (h < 30.) {
    float rise = mu + sqrt(2. * h / R_KM);
    float thin = rise < 0. ? mix(mix(46., 105., uEvening), 24., smoothstep(.1, 4., h)) : 38.;
    float veil = exp(-abs(rise) * thin) * (1. - smoothstep(6., 30., h));
    colour = mix(colour, hazeAt(d), veil * mix(.94, .8, uEvening));
  }
#ifndef LAUNCH_SKY
  float tangent = r * across - R_KM;
  if (!lands && h > 60.) {
    float under = r * sunUp - r * mu * ahead;
    float night = smoothstep(200., -900., under);
    colour += night * (vec3(.006, .014, .030) * exp(-max(tangent, 0.) / 22.) + vec3(.010, .024, .014) * exp(-pow((tangent - 92.) / 12., 2.)) * .7);
  }
  if (moonFirst) colour = mix(colour, moon, moonHere);
#endif
  float off = acos(clamp(ahead, -1., 1.));
  float airless = smoothstep(40., 160., h);
  vec3 blaze = mix(vec3(.9 * exp(-off * 42.)), vec3(1.2, .98, .74) * (.8 * exp(-off * 75.) + .22 * exp(-off * 26.)), airless);
  colour += uGlare * (blaze + (1. - airless * .8) * .16 * exp(-off * 11.) + (1. - airless) * .035 * exp(-off * 3.2));
  gl_FragColor = vec4(colour, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor.rgb = dithered(gl_FragColor.rgb);
}
`;
