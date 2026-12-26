import type * as THREE from 'three';

/* ============================================================================
 * Core Scale, Render, Overlay, and Neurotransmitter Enums
 * ============================================================================ */

export type ScaleLevel = 'macro' | 'column' | 'neuron' | 'synapse';

export type RenderMode =
  | 'bioluminescent'
  | 'aurelia'
  | 'realistic'
  | 'parcellation'
  | 'connectome';

export type OverlayMode = 'none' | 'homunculus' | 'myelin' | 'metabolic';

export type NeurotransmitterType =
  | 'glutamate'
  | 'gaba'
  | 'dopamine'
  | 'serotonin';

export type StructureCategory =
  | 'cortical'
  | 'subcortical'
  | 'tract'
  | 'layer'
  | 'neuron'
  | 'synapse';

export interface ClipPlanes {
  /** Normalized sagittal cut plane (-1..1, where 1 = unclipped). */
  sagittal: number;
  /** Normalized coronal cut plane (-1..1, where 1 = unclipped). */
  coronal: number;
  /** Normalized axial cut plane (-1..1, where 1 = unclipped). */
  axial: number;
}

export interface LayerVisibility {
  cortexLH: boolean;
  cortexRH: boolean;
  subcortical: boolean;
  cerebellum: boolean;
  brainstem: boolean;
  ventricles: boolean;
  tracts: boolean;
  vasculature: boolean;
  labels: boolean;
}

/* ============================================================================
 * Binary MRI Asset Manifest (public/assets/brain/manifest.json)
 *
 * Binary layout conventions:
 * - cortex_lh.bin / cortex_rh.bin (all byte offsets 4-byte aligned):
 *   - pialPositions:     Float32Array (vertexCount * 3)
 *   - inflatedPositions: Float32Array (vertexCount * 3)
 *   - pialNormals:       Int8Array    (vertexCount * 3, [-1, 1] -> [-127, 127])
 *   - inflatedNormals:   Int8Array    (vertexCount * 3, [-1, 1] -> [-127, 127])
 *   - sulc:              Uint8Array   (vertexCount, 0 = gyral crown, 255 = deep sulcus)
 *   - curv:              Uint8Array   (vertexCount, 0 = convex crown, 255 = concave valley)
 *   - regionId:          Uint8Array   (vertexCount, index into corticalRegionIds)
 *   - indices:           Uint16Array (or Uint32Array if vertexCount >= 65535)
 *
 * - subcortical.bin (all byte offsets 4-byte aligned):
 *   - Per structure:
 *     - positions: Float32Array (vertexCount * 3)
 *     - normals:   Int8Array    (vertexCount * 3, [-1, 1] -> [-127, 127])
 *     - indices:   Uint16Array | Uint32Array
 *
 * Coordinate System (FreeSurfer tkregister RAS mm -> Three.js Y-up cm, det=+1):
 *   tx = -(rx - cx) / 10.0  (+X = Anatomical Left, -X = Anatomical Right)
 *   ty = +(rz - cz) / 10.0  (+Y = Superior / Up)
 *   tz = +(ry - cy) / 10.0  (+Z = Anterior / Frontal facing camera)
 * ============================================================================ */

export interface BoundingBox3 {
  min: [number, number, number];
  max: [number, number, number];
}

export interface HemisphereBufferOffsets {
  pialPositions: number;
  inflatedPositions: number;
  pialNormals: number;
  inflatedNormals: number;
  sulc: number;
  curv: number;
  regionId: number;
  indices: number;
}

export interface HemisphereAssetInfo {
  file: string;
  byteLength: number;
  vertexCount: number;
  indexCount: number;
  triangleCount: number;
  indexType: 'uint16' | 'uint32';
  offsets: HemisphereBufferOffsets;
  pialCentroid: [number, number, number];
  inflatedCentroid: [number, number, number];
  boundingBox: BoundingBox3;
}

export interface SubcorticalBufferOffsets {
  positions: number;
  normals: number;
  indices: number;
}

export interface SubcorticalAssetInfo {
  id: string;
  name: string;
  labelIds: number[];
  vertexCount: number;
  indexCount: number;
  triangleCount: number;
  indexType: 'uint16' | 'uint32';
  offsets: SubcorticalBufferOffsets;
  centroid: [number, number, number];
  boundingBox: BoundingBox3;
}

export interface BrainAssetManifest {
  version: string;
  source: string;
  coordinateSystem: string;
  units: 'cm';
  brainCentroidRAS: [number, number, number];
  corticalRegionIds: string[];
  hemispheres: {
    lh: HemisphereAssetInfo;
    rh: HemisphereAssetInfo;
  };
  regionCentroids: {
    lh: Record<string, [number, number, number]>;
    rh: Record<string, [number, number, number]>;
  };
  subcortical: {
    file: string;
    byteLength: number;
    structures: Record<string, SubcorticalAssetInfo>;
  };
  globalBoundingBox: BoundingBox3;
}

/* ============================================================================
 * Educational Encyclopedia, Pathways, Guided Tours & Quiz
 * ============================================================================ */

export interface AnatomicalStructure {
  id: string;
  name: string;
  latinName: string;
  category: StructureCategory;
  lobe?: string;
  hemisphere?: 'left' | 'right' | 'bilateral' | 'midline';
  brodmannAreas?: string[];
  color: string;
  summary: string;
  detailedFunction: string;
  clinicalSignificance: string;
  keyConnections: string[];
  funFact: string;
  scaleLevel: ScaleLevel;
  anchor?: [number, number, number];
}

export interface PathwayStep {
  regionIds: string[];
  tractIds: string[];
  label: string;
  durationSec: number;
}

export interface EEGBandWeights {
  delta: number;
  theta: number;
  alpha: number;
  beta: number;
  gamma: number;
}

export interface PathwaySimulation {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  color: string;
  steps: PathwayStep[];
  eegBandWeights: EEGBandWeights;
  educationalInsight: string;
}

export interface TourStop {
  title: string;
  narration: string;
  scaleLevel: ScaleLevel;
  focusStructureId?: string;
  renderMode?: RenderMode;
  cortexOpacity?: number;
  inflateAmount?: number;
  pathwayId?: string;
  cameraPos?: [number, number, number];
  cameraTarget?: [number, number, number];
}

export interface GuidedTour {
  id: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  stops: TourStop[];
}

export interface QuizQuestion {
  id: string;
  type: 'locate' | 'clinical';
  prompt: string;
  clinicalVignette?: string;
  targetStructureId: string;
  scaleLevel: ScaleLevel;
  hint: string;
  explanation: string;
}

/* ============================================================================
 * Live Biophysical Telemetry (Scales 3 & 4)
 * ============================================================================ */

export interface NeuronHistorySample {
  t: number;
  v: number;
  na: number;
  k: number;
}

export interface NeuronTelemetry {
  membranePotentialMv: number;
  sodiumConductance: number;
  potassiumConductance: number;
  isSpiking: boolean;
  firingRateHz: number;
  demyelinated: boolean;
  conductionVelocityMs: number;
  history: NeuronHistorySample[];
}

export interface SynapseTelemetry {
  neurotransmitter: NeurotransmitterType;
  cascadeStep: number;
  stepTitle: string;
  stepDescription: string;
  vesiclesDocked: number;
  receptorsBound: number;
  ltpStrength: number;
  mgBlockCleared: boolean;
  timeScale: number;
  autoFire: boolean;
}

export interface SynapseConfigPartial {
  neurotransmitter?: NeurotransmitterType;
  timeScale?: number;
  autoFire?: boolean;
}

/* ============================================================================
 * Application State & Projected 3D->2D Labels
 * ============================================================================ */

export interface BrainAppState {
  scaleLevel: ScaleLevel;
  renderMode: RenderMode;
  overlayMode: OverlayMode;
  cortexOpacity: number;
  inflateAmount: number;
  explodeAmount: number;
  clipPlanes: ClipPlanes;
  layers: LayerVisibility;
  selectedStructureId: string | null;
  hoveredStructureId: string | null;
  activePathwayId: string | null;
  activePathwayStepIndex: number;
  activeTourId: string | null;
  activeTourStopIndex: number;
  quizActive: boolean;
  searchOpen: boolean;
  cinemaMode: boolean;
  neurotransmitter: NeurotransmitterType;
  synapseTimeScale: number;
  synapseAutoFire: boolean;
  demyelinated: boolean;
  diveRegionId: string | null;
}

export interface ProjectedLabel {
  id: string;
  name: string;
  x: number;
  y: number;
  visible: boolean;
  category: StructureCategory;
  selected: boolean;
}

export interface LabelAnchor {
  id: string;
  name: string;
  position: THREE.Vector3;
  category: StructureCategory;
}

export interface DiveTarget {
  position: THREE.Vector3;
  normal?: THREE.Vector3;
}

/* ============================================================================
 * Scene Controller Contract (Implemented by all 4 scale sub-scenes)
 *
 * Expected classes & zero-arg constructor signatures:
 * - MacroBrainScene (src/scene/MacroBrainScene.ts)
 *     new MacroBrainScene() — implements SceneController
 *     Loads manifest.json + cortex_lh.bin + cortex_rh.bin + subcortical.bin internally.
 * - CorticalColumnScene (src/scene/CorticalColumnScene.ts)
 *     new CorticalColumnScene() — implements SceneController
 * - HeroNeuronScene (src/scene/HeroNeuronScene.ts)
 *     new HeroNeuronScene() — implements SceneController & NeuronSceneControls
 *     Methods: injectEPSP(amp?), injectIPSP(amp?), triggerBurst(count?),
 *              setDemyelinated(v), getTelemetry(): NeuronTelemetry
 * - SynapseScene (src/scene/SynapseScene.ts)
 *     new SynapseScene() — implements SceneController & SynapseSceneControls
 *     Methods: firePulse(), triggerLTP(), stepCascade(),
 *              setConfig(partial: SynapseConfigPartial), getTelemetry(): SynapseTelemetry
 * ============================================================================ */

export interface SceneController {
  readonly group: THREE.Group;
  update(dt: number, elapsed: number, state: BrainAppState): void;
  setFade(alpha: number): void;
  getPickables(): THREE.Object3D[];
  resolvePick(hit: THREE.Intersection): string | null;
  dispose(): void;
  getDiveTarget?(regionId?: string): DiveTarget;
  getLabelAnchors?(state: BrainAppState): LabelAnchor[];
}

export interface NeuronSceneController extends SceneController {
  injectEPSP(amplitude?: number): void;
  injectIPSP(amplitude?: number): void;
  triggerBurst(count?: number): void;
  setDemyelinated(demyelinated: boolean): void;
  getTelemetry(): NeuronTelemetry;
}

export interface SynapseSceneController extends SceneController {
  firePulse(): void;
  triggerLTP(): void;
  stepCascade(): void;
  setConfig(partial: SynapseConfigPartial): void;
  getTelemetry(): SynapseTelemetry;
}

/* ============================================================================
 * Engine API Exposed to React HUD
 * ============================================================================ */

export type EngineListener = () => void;

export interface BrainEngineAPI {
  setState(partial: Partial<BrainAppState>): void;
  focusStructure(id: string): void;
  diveToScale(level: ScaleLevel, regionId?: string): void;
  resetCamera(): void;
  injectEPSP(): void;
  injectIPSP(): void;
  triggerActionPotentialBurst(): void;
  setDemyelinated(v: boolean): void;
  fireSynapsePulse(): void;
  triggerLTPBurst(): void;
  stepSynapseCascade(): void;
  setSynapseConfig(partial: SynapseConfigPartial): void;
  applyCameraPose(
    pos: [number, number, number],
    target: [number, number, number],
    duration?: number,
  ): void;
  subscribe(listener: EngineListener): () => void;
  getState(): BrainAppState;
  getLabels(): ProjectedLabel[];
  getNeuronTelemetry(): NeuronTelemetry;
  getSynapseTelemetry(): SynapseTelemetry;
}

/* ============================================================================
 * Shared Defaults & Scale Metadata
 * ============================================================================ */

export interface ScalePresetConfig {
  level: ScaleLevel;
  order: number;
  label: string;
  sizeLabel: string;
  subtitle: string;
  minDist: number;
  maxDist: number;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export const SCALE_ORDER: readonly ScaleLevel[] = [
  'macro',
  'column',
  'neuron',
  'synapse',
] as const;

export const SCALE_PRESETS: Record<ScaleLevel, ScalePresetConfig> = {
  macro: {
    level: 'macro',
    order: 0,
    label: 'Whole Brain',
    sizeLabel: '18 cm',
    subtitle: 'Cortical gyri, subcortical nuclei & DTI connectome',
    minDist: 10,
    maxDist: 48,
    cameraPos: [19.2, 6.2, 17.2],
    cameraTarget: [0, -0.9, 0],
  },
  column: {
    level: 'column',
    order: 1,
    label: 'Cortical Layers',
    sizeLabel: '2.4 mm',
    subtitle: '6-layer neocortical minicolumn & laminar circuit',
    minDist: 4,
    maxDist: 20,
    cameraPos: [9.6, 2.4, 10.2],
    cameraTarget: [0, 0, 0],
  },
  neuron: {
    level: 'neuron',
    order: 2,
    label: 'Single Neuron',
    sizeLabel: '200 µm',
    subtitle: 'L5 pyramidal neuron with live Hodgkin-Huxley spikes',
    minDist: 4,
    maxDist: 26,
    cameraPos: [12.2, 2.8, 14.5],
    cameraTarget: [0.4, 0.3, 0],
  },
  synapse: {
    level: 'synapse',
    order: 3,
    label: 'Synapse',
    sizeLabel: '500 nm',
    subtitle: 'Tripartite cleft, vesicle fusion & Hebbian LTP',
    minDist: 3.5,
    maxDist: 18,
    cameraPos: [8.2, 2.1, 9.2],
    cameraTarget: [0, 0, 0],
  },
};

export const DEFAULT_LAYERS: LayerVisibility = {
  cortexLH: true,
  cortexRH: true,
  subcortical: true,
  cerebellum: true,
  brainstem: true,
  ventricles: true,
  tracts: true,
  vasculature: true,
  labels: true,
};

export const DEFAULT_CLIP_PLANES: ClipPlanes = {
  sagittal: 1,
  coronal: 1,
  axial: 1,
};

export const DEFAULT_APP_STATE: BrainAppState = {
  scaleLevel: 'macro',
  renderMode: 'bioluminescent',
  overlayMode: 'none',
  cortexOpacity: 0.86,
  inflateAmount: 0,
  explodeAmount: 0,
  clipPlanes: { ...DEFAULT_CLIP_PLANES },
  layers: { ...DEFAULT_LAYERS },
  selectedStructureId: null,
  hoveredStructureId: null,
  activePathwayId: null,
  activePathwayStepIndex: 0,
  activeTourId: null,
  activeTourStopIndex: 0,
  quizActive: false,
  searchOpen: false,
  cinemaMode: false,
  neurotransmitter: 'glutamate',
  synapseTimeScale: 1.0,
  synapseAutoFire: true,
  demyelinated: false,
  diveRegionId: null,
};
