import { Box3, Mesh, PointLight, Points, ShaderMaterial, Vector3 } from 'three';
import type { BufferGeometry, Color, Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import {
  ANCHOR_IDS,
  AREA_SHAPE_IDS,
  CAMERA_VIEW_IDS,
  PACKING_IDS,
  PART_IDS,
  REGION_IDS,
} from '../ids';
import type { AssemblyState, CameraView, PartId } from '../ids';
import {
  CYCLE_UNITS,
  FINALE,
  FUSE,
  MOMENTS,
  MOMENT_STILLS,
  REAL_SIZE,
  heightAt,
  readShow,
  starList,
  isFlat,
  finaleShells,
  withFewerShells,
} from '../model';
import type { Assembly } from './assembly';
import { composeFirework } from './fireworkAssembly';
import { FLASH_REST_S, FLASH_RISE_S } from './flashGate';
import { MOST_LIGHTS } from './parts/night';

const CLIMBING = 15;
const EASED_S = 2;
const FRAME_S = 0.05;
const SMALL_MISS_M = 10;
const MOST_OFF_CENTRE = 5;
const ONE_BURNS_WHILE_OTHERS_CLIMB_S = 7.5;

let assembly: Assembly;

function stateAt(phase: number, overrides: Partial<AssemblyState> = {}): AssemblyState {
  const choices = { packing: 'ball', fuse: FUSE.default, air: 'on', ...overrides } as const;
  return {
    preset: 'box',
    phase,
    angle: 'front',
    view: { cut: true, tint: true, labels: true },
    finale: null,
    ...choices,
    reading: readShow(phase, choices),
  };
}

function build(phase: number, stillness = false, software = false): Assembly {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software,
    stillness,
  };
  return runNow(composeFirework(resources, stateAt(phase)));
}

function shownParts(): Object3D[] {
  const shown: Object3D[] = [];
  assembly.root.traverseVisible((object) => shown.push(object));
  return shown;
}

function starCounts(): number[] {
  return shownParts().flatMap((object) => {
    if (!(object instanceof Points) || !object.geometry.hasAttribute('launch')) return [];
    return object.geometry.hasAttribute('slot')
      ? []
      : [object.geometry.getAttribute('launch').count];
  });
}

function fire(): Mesh<BufferGeometry, ShaderMaterial> {
  const found: Mesh<BufferGeometry, ShaderMaterial>[] = [];
  assembly.root.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof ShaderMaterial)) return;
    if ('uHeat' in object.material.uniforms) found.push(object);
  });
  return found[found.length - 1];
}

function fireHeat(): number {
  return fire().material.uniforms.uHeat.value as number;
}

function haloOffsets(): Vector3[] {
  const ember = label('ember').parent as Object3D;
  const bead = ember.getWorldPosition(new Vector3());
  return ember
    .getObjectsByProperty('isSprite', true)
    .map((halo) => halo.getWorldPosition(new Vector3()).sub(bead));
}

function shownAuras(): number {
  return shownParts().filter(
    (object) =>
      object instanceof Mesh &&
      object.material instanceof ShaderMaterial &&
      'uPicture' in object.material.uniforms &&
      object.renderOrder > 0,
  ).length;
}

function nightLamp(): PointLight {
  const lamp = assembly.root.getObjectByProperty('isPointLight', true);
  if (!(lamp instanceof PointLight)) throw new Error('lamp');
  return lamp;
}

function skyShader(): ShaderMaterial {
  const found: ShaderMaterial[] = [];
  assembly.root.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof ShaderMaterial)) return;
    if ('uLights' in object.material.uniforms) found.push(object.material);
  });
  const [first, ...others] = found;
  others.forEach(({ defines }) => expect(defines).toEqual(first.defines));
  return first;
}

function lightsInSky(): number {
  return skyShader().uniforms.uLights.value as number;
}

function lightsAllowed(): number {
  return Number(skyShader().defines.LIGHTS);
}

function hue(color: Color): number {
  return color.getHSL({ h: 0, s: 0, l: 0 }).h;
}

function label(id: PartId): Object3D {
  const found = assembly.labelAnchors().get(id);
  if (!found) throw new Error(id);
  return found;
}

function shellGroup(): Object3D {
  return label('casing').parent as Object3D;
}

function drawnBox(object: Object3D): Box3 {
  const box = new Box3();
  object.updateWorldMatrix(true, true);
  object.traverseVisible((part) => {
    if (part instanceof Mesh) box.union(new Box3().setFromObject(part));
  });
  return box;
}

function shownSets(): string[] {
  const sky = assembly.root.getObjectByProperty('isPoints', true)?.parent?.parent;
  const sets = {
    shell: shellGroup(),
    tube: label('tube').parent,
    sky,
    star: assembly.anchor('star'),
  };
  return Object.entries(sets).flatMap(([name, group]) => (group && isShown(group) ? [name] : []));
}

function settle(): void {
  for (let waited = 0; waited < EASED_S; waited += FRAME_S) assembly.update(FRAME_S);
}

describe('firework assembly', () => {
  beforeEach(() => {
    assembly = build(MOMENTS.ballOpen);
  });

  afterEach(() => assembly.dispose());

  it('offers every anchor, label and region in every view', () => {
    CAMERA_VIEW_IDS.forEach((view) =>
      AREA_SHAPE_IDS.forEach((shape) => {
        assembly.show(view, shape);
        ANCHOR_IDS.forEach((id) => {
          const place = assembly.anchor(id).getWorldPosition(new Vector3());
          expect(place.toArray().every(Number.isFinite)).toBe(true);
        });
        REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
        PART_IDS.forEach((id) => {
          const place = label(id).getWorldPosition(new Vector3());
          expect(place.toArray().every(Number.isFinite)).toBe(true);
        });
      }),
    );
  });

  it('shows only the set of the view', () => {
    const sets: Record<CameraView, string[]> = {
      bench: ['shell'],
      tube: ['shell', 'tube'],
      ride: ['shell', 'sky'],
      shore: ['sky'],
      sky: ['sky'],
      skyWide: ['sky'],
      pair: ['sky'],
      starPair: ['sky', 'star'],
      finale: ['sky'],
    };
    assembly.setState(stateAt(CLIMBING));
    CAMERA_VIEW_IDS.forEach((view) => {
      assembly.show(view, 'wide');
      expect(shownSets()).toEqual(sets[view]);
    });
  });

  it('flies the shell at its real size and height until it breaks', () => {
    assembly.show('ride', 'tall');
    assembly.setState(stateAt(CLIMBING));
    const clock = stateAt(CLIMBING).reading.clock ?? 0;
    expect(shellGroup().scale.x).toBe(REAL_SIZE);
    expect(assembly.anchor('shell').position.y).toBeCloseTo(heightAt(clock), 6);
    assembly.setState(stateAt(MOMENTS.starsLit));
    expect(shownSets()).toEqual(['sky']);
  });

  it.each(PACKING_IDS)('burns every star of the %s', (packing) => {
    assembly.show('sky', 'tall');
    assembly.setState(stateAt(MOMENTS.starsLit, { packing }));
    expect(starCounts()).toEqual([starList(packing).length]);
  });

  it('has no star in the sky before the burst and still some in the last frame', () => {
    assembly.show('sky', 'tall');
    assembly.setState(stateAt(CLIMBING));
    expect(starCounts()).toEqual([]);
    assembly.setState(stateAt(CYCLE_UNITS));
    expect(starCounts()).toEqual([starList('ball').length]);
  });

  it('compares with the ball in air only in the wide view without air', () => {
    assembly.setState(stateAt(MOMENTS.ballOpen, { air: 'off' }));
    assembly.show('skyWide', 'tall');
    expect(starCounts()).toHaveLength(2);
    assembly.show('sky', 'tall');
    expect(starCounts()).toHaveLength(1);
  });

  it('turns the shell to its side and then rests', () => {
    assembly.show('pair', 'tall');
    assembly.setState(stateAt(MOMENTS.ballOpen, { packing: 'heart', angle: 'side' }));
    expect(assembly.update(FRAME_S)).toBe(true);
    settle();
    expect(assembly.update(FRAME_S)).toBe(false);
    expect(shellGroup().rotation.y).toBeCloseTo(Math.PI / 2, 6);
  });

  it.each(['front', 'side'] as const)(
    'shows the %s of the flying shell and its pieces',
    (angle) => {
      const turn = angle === 'side' ? Math.PI / 2 : 0;
      assembly.show('ride', 'tall');
      assembly.setState(stateAt(CLIMBING, { packing: 'heart', angle }));
      settle();
      expect(shellGroup().rotation.y).toBeCloseTo(turn, 6);
      assembly.setState(stateAt(MOMENT_STILLS.caseBreaks, { packing: 'heart', angle }));
      expect(fire().parent?.rotation.y).toBeCloseTo(turn, 6);
    },
  );

  it('glows on the burning fuse, not beside it, from the front and from the side', () => {
    assembly.show('ride', 'tall');
    (['front', 'side'] as const).forEach((angle) => {
      assembly.setState(stateAt(CLIMBING, { angle }));
      settle();
      const offsets = haloOffsets();
      expect(offsets.length).toBeGreaterThan(0);
      offsets.forEach(({ x, z }) => {
        expect(x).toBeCloseTo(0, 6);
        expect(z).toBeGreaterThan(0);
      });
    });
  });

  it('turns and opens at once for a reader who asked for less motion', () => {
    assembly.dispose();
    assembly = build(0, true);
    assembly.show('pair', 'tall');
    assembly.setState(stateAt(MOMENTS.ballOpen, { angle: 'side' }));
    expect(assembly.update(FRAME_S)).toBe(false);
    expect(shellGroup().rotation.y).toBeCloseTo(Math.PI / 2, 6);
  });

  it.each([true, false])('lights the breaking case slowly and once a second (cut: %s)', (cut) => {
    const view = { cut, tint: true, labels: true };
    const breaking = stateAt(MOMENT_STILLS.caseBreaks, { view });
    assembly.show('ride', 'tall');
    assembly.setState(breaking);
    const heats = Array.from({ length: 8 }, () => {
      assembly.update(FRAME_S);
      return fireHeat();
    });
    heats.reduce((before, heat) => {
      expect(heat - before).toBeLessThanOrEqual(FRAME_S / FLASH_RISE_S + 1e-6);
      return heat;
    }, 0);
    expect(heats.at(-1)).toBeGreaterThan(0.5);
    assembly.setState(stateAt(CLIMBING, { view }));
    assembly.update(FRAME_S);
    expect(fireHeat()).toBe(0);
    assembly.setState(breaking);
    assembly.update(FLASH_REST_S / 2);
    assembly.update(FRAME_S);
    expect(fireHeat()).toBe(0);
  });

  it('keeps the fire low for a reader who asked for less motion', () => {
    assembly.dispose();
    assembly = build(0, true);
    assembly.show('ride', 'tall');
    assembly.setState(stateAt(MOMENT_STILLS.caseBreaks));
    settle();
    expect(fireHeat()).toBeGreaterThan(0.1);
    expect(fireHeat()).toBeLessThanOrEqual(0.4);
  });

  it('shows the flash only while it has strength', () => {
    assembly.show('sky', 'tall');
    assembly.setFlash(0);
    const dark = shownParts().length;
    assembly.setFlash(1);
    expect(shownParts()).toHaveLength(dark + 1);
  });

  it('glows around the stars in the sky but not beside the breaking shell', () => {
    assembly.show('sky', 'tall');
    expect(shownAuras()).toBe(1);
    assembly.show('ride', 'tall');
    expect(shownAuras()).toBe(0);
    assembly.show('sky', 'tall');
    assembly.setState(stateAt(CLIMBING));
    expect(shownAuras()).toBe(0);
  });

  it('draws the finale with the stars of the page and leaves no trace of it', () => {
    assembly.show('pair', 'tall');
    assembly.setState(stateAt(CYCLE_UNITS));
    const before = shownParts().length;
    assembly.setState(stateAt(CYCLE_UNITS, { finale: FINALE.still, packing: 'heart' }));
    assembly.show('finale', 'tall');
    const drawn = finaleShells('heart').filter(({ burstAt }) => burstAt <= FINALE.still);
    const alight = drawn.filter(({ burstAt }) => FINALE.still - burstAt < 2.5);
    alight.forEach(({ packing }) => expect(starCounts()).toContain(starList(packing).length));
    expect(shownAuras()).toBe(1);
    expect(nightLamp().position.y).toBeGreaterThan(100);
    assembly.setState(stateAt(CYCLE_UNITS, { packing: 'ball' }));
    assembly.show('pair', 'tall');
    expect(shownParts()).toHaveLength(before);
    expect(starCounts()).toEqual([starList('ball').length]);
  });

  it('leaves the sky of the finale dark at its end', () => {
    assembly.setState(stateAt(CYCLE_UNITS, { finale: FINALE.seconds }));
    assembly.show('finale', 'tall');
    expect(nightLamp().color.getHSL({ h: 0, s: 0, l: 0 }).l).toBeCloseTo(0);
  });

  it('lights the sky from many shells only while the finale runs', () => {
    assembly.show('pair', 'tall');
    expect(lightsAllowed()).toBe(1);
    assembly.setState(stateAt(CYCLE_UNITS, { finale: ONE_BURNS_WHILE_OTHERS_CLIMB_S }));
    assembly.show('finale', 'tall');
    expect(lightsAllowed()).toBe(MOST_LIGHTS);
    expect(lightsInSky()).toBeGreaterThan(1);
    assembly.setState(stateAt(CYCLE_UNITS));
    assembly.show('pair', 'tall');
    expect(lightsAllowed()).toBe(1);
    expect(lightsInSky()).toBe(1);
  });

  it('puts the one light of a software renderer where the stars of the finale burn', () => {
    assembly.dispose();
    assembly = build(CYCLE_UNITS, false, true);
    const clock = ONE_BURNS_WHILE_OTHERS_CLIMB_S;
    assembly.setState(stateAt(CYCLE_UNITS, { finale: clock }));
    assembly.show('finale', 'tall');
    const fired = withFewerShells(finaleShells('ball')).filter(
      ({ burstAt, fuse }) => burstAt - fuse < clock,
    );
    const alight = fired.filter(({ burstAt }) => burstAt <= clock && clock - burstAt < EASED_S);
    expect(alight).toHaveLength(1);
    expect(fired.filter(({ burstAt }) => burstAt > clock).length).toBeGreaterThan(1);
    const [{ x, z, height }] = alight;
    expect([lightsAllowed(), lightsInSky()]).toEqual([1, 1]);
    const [place] = skyShader().uniforms.uBurst.value as Vector3[];
    expect(Math.hypot(place.x - x, place.z - z)).toBeLessThan(SMALL_MISS_M);
    expect(Math.abs(place.y - height)).toBeLessThan(SMALL_MISS_M);
    expect(nightLamp().position.distanceTo(place)).toBeCloseTo(0, 6);
    expect(shownAuras()).toBe(0);
  });

  describe('for the card', () => {
    const view = { cut: true, tint: true, labels: true };

    function lookOf(overrides: Partial<AssemblyState>, phase: number = MOMENTS.ballOpen): string {
      assembly.setState(stateAt(phase, { packing: 'heart', ...overrides }));
      settle();
      return assembly.closeUp.look();
    }

    function whileAlone<Seen>(see: () => Seen): Seen {
      const seen: Seen[] = [];
      assembly.closeUp.showAlone(() => seen.push(see()));
      expect(seen).toHaveLength(1);
      return seen[0];
    }

    beforeEach(() => assembly.show('pair', 'tall'));

    it('looks different for another pattern, cut, tint or angle, and for nothing else', () => {
      const heart = lookOf({});
      const others = [
        lookOf({ packing: 'smiley' }),
        lookOf({ view: { ...view, cut: false } }),
        lookOf({ view: { ...view, tint: false } }),
        lookOf({ angle: 'side' }),
      ];
      expect(new Set([heart, ...others]).size).toBe(others.length + 1);
      expect(lookOf({}, MOMENT_STILLS.colourChange)).toBe(heart);
      expect(lookOf({ view: { ...view, labels: false } })).toBe(heart);
    });

    it('keeps the look of the shell it has built when the state it holds is written over', () => {
      const held = stateAt(MOMENTS.ballOpen, { packing: 'heart' });
      assembly.setState(held);
      const heart = assembly.closeUp.look();
      Object.assign(held, stateAt(CLIMBING, { packing: 'ring' }));
      expect(assembly.closeUp.look()).toBe(heart);
      assembly.setState(held);
      expect(assembly.closeUp.look()).not.toBe(heart);
    });

    it('changes its look step by step while the shell turns', () => {
      const front = lookOf({});
      assembly.setState(stateAt(MOMENTS.ballOpen, { packing: 'heart', angle: 'side' }));
      assembly.update(FRAME_S);
      const turning = assembly.closeUp.look();
      settle();
      expect(new Set([front, turning, assembly.closeUp.look()]).size).toBe(3);
    });

    it('shows the shell and nothing else, and then the burst as before', () => {
      lookOf({});
      const before = shownParts();
      const { intensity } = nightLamp();
      expect(intensity).toBeGreaterThan(0);
      const alone = whileAlone(() => ({
        sets: shownSets(),
        lamp: isShown(nightLamp()),
        power: nightLamp().intensity,
        place: shellGroup().position.toArray(),
        size: shellGroup().scale.x,
      }));
      expect(alone).toEqual({ sets: ['shell'], lamp: true, power: 0, place: [0, 0, 0], size: 1 });
      expect(shownParts()).toEqual(before);
      expect(nightLamp().intensity).toBe(intensity);
      expect(shellGroup().position).toEqual(assembly.anchor('shell').position);
    });

    it.each([true, false])('keeps the shell in the middle from both sides (cut: %s)', (cut) => {
      (['front', 'side'] as const).forEach((angle) => {
        lookOf({ angle, view: { ...view, cut } });
        const { min, max } = whileAlone(() => drawnBox(shellGroup()));
        expect(Math.abs(min.x + max.x) / 2).toBeLessThan(MOST_OFF_CENTRE);
      });
    });
  });

  it('draws no picture of the burst on a software renderer', () => {
    assembly.dispose();
    assembly = build(MOMENTS.ballOpen, false, true);
    assembly.show('sky', 'tall');
    expect(shownAuras()).toBe(0);
  });

  it('lights the shore from the burst in the colour of the stars', () => {
    assembly.show('shore', 'tall');
    const lamp = nightLamp();
    expect(lamp.position.y).toBeGreaterThan(heightAt(FUSE.default) * 0.9);
    const red = hue(lamp.color);
    assembly.setState(stateAt(MOMENT_STILLS.colourChange + 2));
    expect(Math.abs(hue(lamp.color) - red)).toBeGreaterThan(0.2);
  });

  it('hides a label together with the part it names', () => {
    assembly.show('bench', 'tall');
    expect(isShown(label('sheet'))).toBe(false);
    expect(isShown(label('innerStars'))).toBe(false);
    PACKING_IDS.forEach((packing) => {
      assembly.setState(stateAt(MOMENTS.ballOpen, { packing }));
      expect(isShown(label('sheet'))).toBe(isFlat(packing));
    });
    assembly.setState(stateAt(MOMENTS.ballOpen, { packing: 'double' }));
    expect(isShown(label('innerStars'))).toBe(true);
    assembly.show('starPair', 'tall');
    expect(isShown(label('firstColour'))).toBe(true);
    assembly.setState(stateAt(MOMENTS.lastLight));
    expect(isShown(label('firstColour'))).toBe(false);
  });
});
