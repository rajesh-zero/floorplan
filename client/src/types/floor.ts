export type MeasurementUnit = 'ft' | 'in' | 'm';

export type DesignMode = 'plot' | 'floorplan';

export type ThemePreference = 'system' | 'light' | 'dark';

export type StairVariant = 'single' | 'split_2' | 'split_3';

export type StairDirection = 'cw' | 'ccw';

export type WallThicknessIn = 5 | 10;

export type DoorWall = 'top' | 'bottom' | 'left' | 'right';

export type DoorType = 'single' | 'split' | 'opening';

export type WindowType = 'single' | 'split' | 'sliding';

export interface BlockDoorConfig {
  id?: string;
  enabled: boolean;
  isOpen?: boolean;
  wall: DoorWall;
  type: DoorType;
  widthFt: number;
  heightFt: number;
  /** Normalized 0..1 position along the selected wall (0.5 = centered) */
  offsetRatio: number;
}

export interface BlockWindowConfig {
  id?: string;
  enabled: boolean;
  isOpen?: boolean;
  wall: DoorWall;
  type: WindowType;
  widthFt: number;
  heightFt: number;
  sillHeightFt: number;
  /** Normalized 0..1 position along the selected wall (0.5 = centered) */
  offsetRatio: number;
}

export type SuiteAlign = 'start' | 'center' | 'end';

export type WashroomConfigKind = 'attached_bath' | 'common_bath' | 'bath_plus_shower';

export type WardrobeConfigKind = 'hinged' | 'sliding' | 'walk_in' | 'open_shelves';

export interface AttachedWashroomConfig {
  enabled: boolean;
  side: DoorWall;
  align: SuiteAlign;
  offsetFt?: number;
  insetFt?: number;
  config: WashroomConfigKind;
  spanFt: number;
  depthFt: number;
  heightFt?: number;
  doors?: BlockDoorConfig[];
}

export interface AttachedWardrobeConfig {
  enabled: boolean;
  side: DoorWall;
  align: SuiteAlign;
  offsetFt?: number;
  insetFt?: number;
  config: WardrobeConfigKind;
  spanFt: number;
  depthFt: number;
  heightFt?: number;
  doors?: BlockDoorConfig[];
}

export type RoadFacing = 'south' | 'north' | 'east' | 'west';

export type RoomBlockType =
  | 'bedroom'
  | 'master_bedroom'
  | 'wardrobe'
  | 'attached_bathroom'
  | 'master_suite'
  | 'master_suite_walkin'
  | 'kitchen'
  | 'hall'
  | 'dining'
  | 'hall_dining'
  | 'double_height_hall'
  | 'bathroom'
  | 'common_bathroom'
  | 'washroom'
  | 'staircase'
  | 'stair_closure'
  | 'balcony'
  | 'porch'
  | 'corridor'
  | 'study'
  | 'utility'
  | 'indian_shop'
  | 'custom'
  | 'garden'
  | 'boundary_wall'
  | 'grill_wall'
  | 'sliding_window'
  | 'railing'
  | 'gate_double'
  | 'gate_sliding'
  | 'gate_wicket'
  | 'open_to_sky'
  | 'car_hatchback'
  | 'car_sedan'
  | 'car_suv'
  | 'scooter'
  | 'motorbike'
  | 'entry_veranda'
  | 'people_family'
  | 'person_male'
  | 'person_female'
  | 'person_child'
  | 'decor_fridge_single'
  | 'decor_fridge_double'
  | 'decor_chair_dining'
  | 'decor_chair_arm'
  | 'decor_chair_office'
  | 'decor_table_coffee'
  | 'decor_table_study'
  | 'decor_table_round'
  | 'decor_table_dining'
  | 'decor_tv'
  | 'decor_bed'
  | 'decor_sofa'
  | 'decor_kitchen_single'
  | 'decor_kitchen_l'
  | 'decor_commode'
  | 'decor_buckets'
  | 'decor_tree'
  | 'decor_grass'
  | 'decor_plant'
  | 'decor_flowers'
  | 'decor_nameplate';

export interface BlockPart {
  dxFt: number;
  dyFt: number;
  widthFt: number;
  depthFt: number;
}

export interface FloorBlock {
  id: string;
  type: RoomBlockType;
  label: string;
  floor: number;
  xFt: number;
  yFt: number;
  widthFt: number;
  depthFt: number;
  heightFt?: number;
  mountHeightFt?: number;
  wallPattern?: 'plain' | 'brick' | 'stone' | 'slats';
  mountWallId?: string;
  gateOpen?: boolean;
  rotation: 0 | 90 | 180 | 270;
  color?: string;
  parts?: BlockPart[];
  stairVariant?: StairVariant;
  stairDirection?: StairDirection;
  wallThicknessIn?: WallThicknessIn;
  door?: BlockDoorConfig;
  doors?: BlockDoorConfig[];
  window?: BlockWindowConfig;
  windows?: BlockWindowConfig[];
  attachedWashroom?: AttachedWashroomConfig;
  attachedWardrobe?: AttachedWardrobeConfig;
  locked?: boolean;
  notes?: string;
}

export interface PlotConfig {
  widthFt: number;
  depthFt: number;
  roadFacing: RoadFacing;
  setbackFrontFt: number;
  setbackBackFt: number;
  setbackLeftFt: number;
  setbackRightFt: number;
}

export interface FloorPlanData {
  version: 1;
  floors: number[];
  activeFloor: number;
  floorHeightsFt?: Record<number, number>;
  plot: PlotConfig | null;
  blocks: FloorBlock[];
  snapToGrid: boolean;
  snapToBlocks: boolean;
  preventOverlap: boolean;
  gridStepFt: number;
}

export interface FloorPlanRecord {
  id: number;
  title: string;
  designMode: DesignMode;
  unit: MeasurementUnit;
  plotWidth: number | null;
  plotDepth: number | null;
  plotArea: number | null;
  builtArea: number;
  estimatedCost: number | null;
  blockCount: number;
  planData: FloorPlanData;
  createdAt?: string;
  updatedAt?: string;
}

export interface FloorPlanSummary {
  id: number;
  title: string;
  designMode: DesignMode;
  unit: MeasurementUnit;
  plotWidth: number | null;
  plotDepth: number | null;
  plotArea: number | null;
  builtArea: number;
  estimatedCost: number | null;
  blockCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SnapGuide {
  axis: 'x' | 'y';
  posFt: number;
  startFt: number;
  endFt: number;
  kind: 'block' | 'plot' | 'setback';
}

export interface UserAccount {
  id: number;
  email: string;
  name: string;
  role: string;
  createdAt?: string;
}

export interface ApiTokenItem {
  id: number;
  name: string;
  last_used_at: string | null;
  created_at: string;
}
