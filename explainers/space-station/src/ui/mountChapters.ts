import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { EARTH_RETURN_KW, TEMPERATURE_RANGE } from '../model/heat';
import { shownWing, sliderTemperature } from '../state';
import type { StationStore } from '../state';
import { formatDegrees, formatWingNet, formatWingPower } from './format';
import { heatInText, heatOutText, loopAText } from './readouts';

function mountShine(root: Document, store: StationStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'shine'), store, {
    control: 'radiator-temperature',
    range: TEMPERATURE_RANGE,
    select: (state) => {
      const { temperature, sent, net } = shownWing(state);
      return [sliderTemperature(state), temperature, sent, net] as const;
    },
    value: ([position]) => position,
    format: ([, temperature]) => formatDegrees(temperature),
    set: (state, position) => state.setRadiatorTemperature(position),
    readouts: {
      wingSent: ([, , sent]) => formatWingPower(sent),
      wingBack: () => formatWingPower(EARTH_RETURN_KW),
      wingNet: ([, , , net]) => formatWingNet(net),
    },
  });
}

function mountDown(root: Document, store: StationStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'down'), store, {
    downIn: heatInText,
    downOut: heatOutText,
    downA: loopAText,
  });
}

export function mountStationUi(root: Document, store: StationStore): Disposer {
  return disposeAll([mountShine(root, store), mountDown(root, store)]);
}
