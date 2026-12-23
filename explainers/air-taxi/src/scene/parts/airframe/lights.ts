import {
  AdditiveBlending,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
} from 'three';
import { registered } from '@core/scene/meshes';
import type { Scheme } from '@core/theme';
import type { FlightReading, Point } from '../../../ids';
import { wingChordY } from '../../../model/layout';
import { SCHEME_COLORS } from '../../../theme';
import type { PartContext } from '../context';
import { WORLD_GROUP } from '../context';
import { wingStation } from './foil';
import { TAIL_CAP, bodySection } from './shape';

const LIGHT_Z = 5.02;
const LENS_RADIUS_M = 0.028;
const LENS_SINK_M = 0.012;
const GLOW_SIZE_M = 0.35;
const FLASH_SIZE_M = 1.1;
const STROBE_PERIOD_S = 1.4;
const FLASH_S = 0.09;
const LARGEST_STEP_S = 0.25;
const WHITE = '#fff6e8';
const GLOW_OPACITY: Readonly<Record<Scheme, number>> = { dark: 0.95, light: 0.5 };

interface Lamp {
  readonly at: Point;
  readonly color: string;
}

function lamps(scheme: Scheme): readonly Lamp[] {
  const colors = SCHEME_COLORS[scheme];
  const tip = (side: number): Point => [
    wingStation(LIGHT_Z).leadingEdge - LENS_SINK_M,
    wingChordY(LIGHT_Z),
    side * LIGHT_Z,
  ];
  const tail = bodySection(TAIL_CAP.end + LENS_SINK_M);
  return [
    { at: tip(-1), color: colors.navRed },
    { at: tip(1), color: colors.navGreen },
    { at: [TAIL_CAP.end + LENS_SINK_M, tail.centre, 0], color: WHITE },
  ];
}

export interface NavLights {
  readonly group: Group;
  update(flight: FlightReading): void;
  setScheme(scheme: Scheme): void;
}

function sprite(material: SpriteMaterial, at: Point, size: number): Sprite {
  const glow = new Sprite(material);
  glow.position.set(...at);
  glow.scale.setScalar(size);
  return glow;
}

export function buildNavLights(context: PartContext): NavLights {
  const group = new Group();
  const glowMaterial = (color: string) =>
    registered(
      context,
      WORLD_GROUP,
      new SpriteMaterial({
        map: context.textures.glow,
        color,
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
  const lens = context.tracker.track(new SphereGeometry(LENS_RADIUS_M, 12, 8));
  const flash = glowMaterial(WHITE);
  const steady = lamps(context.scheme).map(({ at, color }) => {
    const material = glowMaterial(color);
    const bulb = new Mesh(lens, registered(context, WORLD_GROUP, new MeshBasicMaterial({ color })));
    bulb.position.set(...at);
    group.add(bulb, sprite(material, at, GLOW_SIZE_M), sprite(flash, at, FLASH_SIZE_M));
    return material;
  });
  let clock = 0;
  let strobe = STROBE_PERIOD_S / 2;
  const setScheme = (scheme: Scheme) => {
    steady.forEach((material) => (material.opacity = GLOW_OPACITY[scheme]));
  };
  setScheme(context.scheme);
  return {
    group,
    setScheme,
    update(flight) {
      const step = Math.abs(flight.clock - clock) / Math.max(1, flight.timeLapse);
      clock = flight.clock;
      if (step < LARGEST_STEP_S) strobe = (strobe + step) % STROBE_PERIOD_S;
      flash.opacity = strobe < FLASH_S ? 1 - strobe / FLASH_S : 0;
      flash.visible = flash.opacity > 0;
    },
  };
}
