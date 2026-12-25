import type { MaterialLibrary, PartGroup } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
import type { AssemblyState, PartId, WaveKind } from '../ids';
import { lonToX } from '../model/scale';
import { leadPulse } from '../model/waves';
import { createAnchors } from './anchors';
import type { Leads } from './anchors';
import type { Assembly, AssemblyResources } from './assembly';
import { SettlingOcean, largestOf } from './drawnOcean';
import { Flattening } from './flattening';
import type { Shape } from './flattening';
import { buildParts } from './parts';
import type { Parts } from './parts';
import type { PartContext } from './parts/context';
import { CALM_MS } from './parts/wind';
import { OceanFields } from './parts/fields';
import { regionOf } from './regions';

const LIFTS = { land: 0.012, sky: 0.03 } as const;
const TOO_FLAT_FOR_TWO_SEAS = 0.12;
const LEAST_BURST = 0.001;
const FIRST_DISTANCE = 40;

type Kept = Pick<AssemblyState, 'extras' | 'kit' | 'view'> & { readonly leads: Leads };

function kept({ ocean, extras, kit, view }: AssemblyState): Kept {
  const leadE = (kind: WaveKind) => leadPulse(ocean.pulses, kind)?.lonE ?? null;
  return {
    extras: { ...extras },
    kit: { ...kit },
    view: { ...view },
    leads: { kelvin: leadE('kelvin'), rossby: leadE('rossby') },
  };
}

function assemble(parts: Parts, context: PartContext, first: AssemblyState): Assembly {
  const { homes, groups, air, gear, edge, otherSea } = parts;
  const { fields, stillness, tracker } = context;
  const { uniforms } = fields;
  const settling = new SettlingOcean(first.ocean, stillness);
  const { drawn } = settling;
  const flattening = new Flattening(first.view.trueShape);
  const anchors = createAnchors(parts);
  let state = kept(first);
  let clock = 0;
  let distance = FIRST_DISTANCE;
  let shape: Shape = flattening.shape;

  const show = (id: PartId, visible: boolean) => {
    const group = groups.get(id);
    if (group) group.visible = visible;
  };

  const refreshView = () => {
    const { view, extras } = state;
    const small = shape.small > 0;
    show('tradeWind', view.wind && small && largestOf(drawn.windMs) > CALM_MS);
    show('windBurst', view.wind && small && drawn.burstStrength > LEAST_BURST);
    show('airLoop', view.wind && small && extras.airLoop);
    show('stormClouds', view.clouds);
    air.rain.mesh.visible = small;
    show('kelvinWave', small && gear.kelvin.isSeen(drawn));
    show('rossbyWave', small && gear.rossby.isSeen(drawn));
    show('floats', small && extras.floats);
    show('thermometer', small && extras.thermometer);
    show('upwelling', small);
    show('anchoveta', small);
    show('buoys', small && extras.kit);
    show('argo', small && extras.kit);
    show('satellite', small && extras.kit);
    gear.satellite.track.visible = small && extras.kit;
    show('wholeOcean', view.trueShape || flattening.isMoving);
    uniforms.uTemperature.value = Number(view.temperature);
  };

  const refreshSquash = () => {
    shape = flattening.shape;
    homes.ocean.scale.y = shape.ocean;
    homes.land.scale.y = shape.ocean;
    homes.sky.scale.y = shape.sky;
    homes.land.position.y = LIFTS.land * shape.share;
    homes.sky.position.y = LIFTS.sky * shape.share;
    otherSea.visible = shape.ocean > TOO_FLAT_FOR_TWO_SEAS;
    uniforms.uRelief.value = shape.ocean;
    uniforms.uFade.value = shape.small;
  };

  const refreshOcean = () => {
    fields.write(drawn);
    uniforms.uBurst.value.set(lonToX(drawn.burstE), drawn.burstStrength);
    gear.rising.set(drawn);
    air.trades.set(drawn);
    air.burst.set(drawn);
    air.loop.set(drawn);
  };

  const refreshMoving = () => {
    const { extras, kit, view, leads } = state;
    air.clouds.set(drawn, clock);
    air.rain.set(air.clouds.homes, drawn);
    if (!view.clouds) uniforms.uStorms.value.forEach((shadow) => shadow.setW(0));
    gear.school.set(drawn, clock, shape.small);
    if (extras.floats) gear.floats.set(drawn, clock, shape.small);
    if (extras.kit) {
      gear.buoys.set(drawn, clock, shape.small);
      gear.argo.set(kit, drawn, shape.small);
      gear.satellite.set(kit, shape.small);
    }
    anchors.place(drawn, leads);
    edge.set(shape.edge, distance);
  };

  const refresh = () => {
    refreshSquash();
    refreshOcean();
    refreshView();
    refreshMoving();
  };

  const drift = (deltaSeconds: number) => {
    clock += deltaSeconds;
    uniforms.uTime.value = clock;
    air.trades.update(deltaSeconds, drawn);
    air.burst.update(deltaSeconds, drawn);
    air.lightning.update(deltaSeconds, air.clouds.homes);
    gear.rising.update(deltaSeconds, drawn);
  };

  refresh();

  return {
    root: homes.root,
    setState(next) {
      state = kept(next);
      settling.take(next.ocean);
      flattening.aim(next.view.trueShape, stillness);
      refresh();
    },
    update(deltaSeconds, cameraDistance) {
      distance = cameraDistance;
      if (stillness) {
        edge.set(shape.edge, distance);
        return false;
      }
      const settles = settling.advance(deltaSeconds);
      const squashes = flattening.advance(deltaSeconds);
      if (settles || squashes) refresh();
      if (flattening.isFlat) {
        edge.set(shape.edge, distance);
        return !settling.isSettled;
      }
      drift(deltaSeconds);
      refreshMoving();
      return true;
    },
    labelAnchors: () => anchors.all,
    region: regionOf,
    warmUp: (compile) => compileHidden(homes.root, compile),
    dispose() {
      homes.root.removeFromParent();
      tracker.dispose();
    },
  };
}

export function* composeElNino(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const context: PartContext = {
    materials: resources.materials as MaterialLibrary<PartGroup<PartId>>,
    textures: resources.textures,
    software: resources.software,
    stillness: resources.stillness,
    tracker,
    fields: new OceanFields(tracker),
  };
  const parts = yield* buildParts(context);
  yield;
  return assemble(parts, context, state);
}
