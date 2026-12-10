export const MACHINE_IDS = ['moka', 'drip', 'espresso'] as const;

export type MachineId = (typeof MACHINE_IDS)[number];

export const MOKA_PART_IDS = [
  'mokaPot',
  'mokaBurner',
  'mokaBoiler',
  'mokaAirSpace',
  'mokaValve',
  'mokaFunnel',
  'mokaGrounds',
  'mokaGasket',
  'mokaFilterPlate',
  'mokaColumn',
  'mokaTopChamber',
] as const;

export const DRIP_PART_IDS = [
  'dripMachine',
  'dripReservoir',
  'dripCheckValve',
  'dripHeater',
  'dripThermostat',
  'dripRiser',
  'dripShowerhead',
  'dripBasket',
  'dripGrounds',
  'dripCarafe',
  'dripHotPlate',
] as const;

export const ESPRESSO_PART_IDS = [
  'espressoMachine',
  'espressoTank',
  'espressoPump',
  'espressoOpv',
  'espressoBoiler',
  'espressoValve',
  'espressoGroup',
  'espressoShowerScreen',
  'espressoBasket',
  'espressoPuck',
  'espressoPortafilter',
  'espressoCup',
] as const;

export const PART_IDS = [...MOKA_PART_IDS, ...DRIP_PART_IDS, ...ESPRESSO_PART_IDS] as const;

export type PartId = (typeof PART_IDS)[number];

export const MACHINE_PARTS: Readonly<Record<MachineId, readonly PartId[]>> = {
  moka: MOKA_PART_IDS,
  drip: DRIP_PART_IDS,
  espresso: ESPRESSO_PART_IDS,
};

export const MACHINE_NAME_PARTS: Readonly<Record<MachineId, PartId>> = {
  moka: 'mokaPot',
  drip: 'dripMachine',
  espresso: 'espressoMachine',
};

export const PART_MACHINE = Object.fromEntries(
  MACHINE_IDS.flatMap((machine) => MACHINE_PARTS[machine].map((part) => [part, machine])),
) as Readonly<Record<PartId, MachineId>>;

export const PHASE_IDS = ['build', 'rise', 'brew', 'end'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'flowStart',
  'espressoPeak',
  'firstDrop',
  'mokaPeak',
  'mokaSputter',
  'dripLastSlug',
  'espressoRelease',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const PRESET_IDS = ['job', 'moka', 'drip', 'espresso', 'puck', 'cup'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const PATH_STEP_IDS = ['tank', 'pump', 'opv', 'boiler', 'valve', 'group', 'cup'] as const;

export type PathStepId = (typeof PATH_STEP_IDS)[number];

export const CHAPTER_ACTION_IDS = ['machine', 'pathStep'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const VIEW_IDS = ['cutaway', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = ['counter', 'machine', 'bed', 'cups'] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = [
  'counter',
  'cups',
  'moka',
  'drip',
  'espresso',
  'mokaBed',
  'dripBed',
  'espressoBed',
] as const;

export type RegionId = (typeof REGION_IDS)[number];

export const BED_REGIONS: Readonly<Record<MachineId, RegionId>> = {
  moka: 'mokaBed',
  drip: 'dripBed',
  espresso: 'espressoBed',
};

export interface BrewReading {
  machine: MachineId;
  phase: PhaseId;
  seconds: number;
  pressureBar: number;
  waterTempC: number;
  coffeeMl: number;
}

export interface MokaPose {
  boilerWater: number;
  waterTint: number;
  pathFill: number;
  columnFlow: number;
  topCoffee: number;
  sputter: number;
  pressureShare: number;
}

export interface DripPose {
  reservoirWater: number;
  waterTint: number;
  heat: number;
  spurting: number;
  showerFlow: number;
  bedWet: number;
  basketPool: number;
  carafeFlow: number;
  carafeCoffee: number;
}

export interface EspressoPose {
  pumpOn: boolean;
  pressureShare: number;
  bypass: number;
  groupOpen: boolean;
  venting: number;
  puckWet: number;
  streamFlow: number;
  cupCoffee: number;
  waterTint: number;
}

export interface MachinePoses {
  moka: MokaPose;
  drip: DripPose;
  espresso: EspressoPose;
}

export interface AssemblyState extends MachinePoses {
  phase: number;
  machine: MachineId;
  view: ViewOptions;
}
