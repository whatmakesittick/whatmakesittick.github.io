export const PART_IDS = [
  'deck',
  'lightRim',
  'bindings',
  'battery',
  'cornerMotors',
  'sideMotors',
  'centreMotors',
  'propellers',
  'controllers',
  'legs',
  'rider',
  'stoppedMotor',
  'wake',
  'forceArrows',
  'centreOfMass',
  'takeOffPad',
  'landingPlatform',
  'gorge',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'stoppedMotor',
  'sideMotors',
  'cornerMotors',
  'centreMotors',
  'propellers',
  'controllers',
  'battery',
  'bindings',
  'lightRim',
  'centreOfMass',
  'forceArrows',
  'wake',
  'deck',
  'rider',
  'legs',
  'takeOffPad',
  'landingPlatform',
  'gorge',
];

export const LEFT_LABEL_PART_IDS: readonly PartId[] = [
  'deck',
  'battery',
  'cornerMotors',
  'legs',
  'takeOffPad',
  'gorge',
  'wake',
  'centreOfMass',
];

export const MOTOR_IDS = [
  'cornerNoseToe',
  'cornerNoseHeel',
  'cornerTailToe',
  'cornerTailHeel',
  'sideNoseToe',
  'sideNoseHeel',
  'sideTailToe',
  'sideTailHeel',
  'centreNose',
  'centreTail',
] as const;

export type MotorId = (typeof MOTOR_IDS)[number];

export const MOTOR_GROUP_PART_IDS = ['cornerMotors', 'sideMotors', 'centreMotors'] as const;

export type MotorGroupPartId = (typeof MOTOR_GROUP_PART_IDS)[number];

export type SpinDirection = 'cw' | 'ccw';

export const PHASE_IDS = [
  'spinUp',
  'liftOff',
  'hover',
  'lean',
  'cruise',
  'brake',
  'landing',
] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'liftOff',
  'motorStops',
  'leanStart',
  'cruising',
  'brakeStart',
  'touchdown',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const PRESET_IDS = ['board', 'lift', 'balance', 'moving', 'energy', 'failure'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const CHAPTER_ACTION_IDS = ['moment', 'motors'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const RIDER_KGS = [60, 75, 100] as const;

export type RiderKg = (typeof RIDER_KGS)[number];

export const MOTORS_CHOICES = ['all', 'oneOut'] as const;

export type MotorsChoice = (typeof MOTORS_CHOICES)[number];

export const VIEW_IDS = ['airflow', 'forces', 'centreOfMass', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'boardWide',
  'liftLow',
  'motorClose',
  'gorgeChase',
  'discsAbove',
  'failureClose',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = ['board', 'pad', 'platform', 'run', 'gorge'] as const;

export type RegionId = (typeof REGION_IDS)[number];

export const ANCHOR_IDS = [
  'board',
  'rider',
  'sideMotorsToe',
  'stoppedMotor',
  'battery',
  'wakeSpot',
] as const;

export type AnchorId = (typeof ANCHOR_IDS)[number];

export const SURFACE_KINDS = ['pad', 'water', 'platform'] as const;

export type SurfaceKind = (typeof SURFACE_KINDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export type PlanOffset = readonly [x: number, z: number];

export interface ArmStance {
  out: number;
  flex: number;
  bend: number;
}

export interface HeadStance {
  yaw: number;
  down: number;
  levelTilt: number;
  levelRoll: number;
}

export interface RiderStance {
  shift: PlanOffset;
  knee: number;
  hip: number;
  ankle: number;
  lean: number;
  torsoYaw: number;
  arms: Readonly<Record<'left' | 'right', ArmStance>>;
  head: HeadStance;
}

export interface FlightReading {
  phase: PhaseId;
  position: Point;
  comHeight: number;
  tilt: number;
  roll: number;
  height: number;
  speed: number;
  distance: number;
  onGround: boolean;
  thrustN: number;
  maxThrustN: number;
  motorThrustsN: readonly number[];
  motorShares: readonly number[];
  propRevPerSecond: readonly number[];
  stopped: number | null;
  powerW: number;
  wakeSpeed: number;
  surface: SurfaceKind;
  surfaceGap: number;
  wakeOnSurface: number;
  groundEffect: number;
  riderShift: PlanOffset;
  stance: RiderStance;
}

export interface BatteryReading {
  share: number;
  hoverMinutesLeft: number;
}

export interface ChaseTarget {
  position: Point;
  heading: number;
  pitch: number;
  roll: number;
  span: number;
}

export interface AssemblyState {
  phase: number;
  playing: boolean;
  flight: FlightReading;
  battery: BatteryReading;
  riderKg: RiderKg;
  motors: MotorsChoice;
  view: ViewOptions;
}
