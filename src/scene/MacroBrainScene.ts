import * as THREE from 'three';
import type {
  BrainAppState,
  BrainAssetManifest,
  DiveTarget,
  HemisphereAssetInfo,
  LabelAnchor,
  OverlayMode,
  RenderMode,
  SceneController,
  SubcorticalAssetInfo,
} from '../types/brain';
import {
  CORTICAL_REGION_COLORS,
  STRUCTURES_BY_ID,
} from '../data/neuroanatomy';
import { getPathwayById } from '../data/pathways';
import {
  createCortexMaterials,
  createDefaultCortexUniforms,
  MAX_CORTICAL_REGIONS,
  type CortexUniforms,
} from './shaders/cortexShader';
import {
  buildMicroLandmarks,
  createSubcorticalMaterial,
  getPaletteForSubcortical,
} from './shaders/subcorticalShader';
import {
  buildTractography,
  type TractographyResult,
} from './TractographyBuilder';
import {
  buildVasculature,
  type VasculatureResult,
} from './VasculatureBuilder';

interface HemisphereBundle {
  hemi: 'lh' | 'rh';
  sign: 1 | -1;
  geometry: THREE.BufferGeometry;
  uniforms: CortexUniforms;
  depthPrepass: THREE.Mesh;
  frontShaded: THREE.Mesh;
  backShaded: THREE.Mesh;
  pialPositions: Float32Array;
  inflatedPositions: Float32Array;
  pialNormals: Int8Array;
  inflatedNormals: Int8Array;
  regionIds: Uint8Array;
}

interface SubcorticalMeshHandle {
  id: string;
  name: string;
  category: 'subcortical' | 'cerebellum' | 'brainstem' | 'ventricles';
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  centroid: THREE.Vector3;
}

const RENDER_MODE_INT: Record<RenderMode, number> = {
  bioluminescent: 0,
  realistic: 1,
  parcellation: 2,
  connectome: 3,
  aurelia: 4,
};

const CONSTELLATION_VERTEX_SHADER = /* glsl */ `
#define MAX_REGIONS 40

attribute vec3 aInflatedPos;
attribute float aRegionId;
attribute float aHemiSign;
attribute float aSeed;
attribute float aSize;

uniform float uInflate;
uniform float uExplode;
uniform float uTime;
uniform float uRegionActivity[MAX_REGIONS];
uniform float uPixelRatio;

varying vec3 vWorldPos;
varying float vTwinkle;
varying float vActivity;
varying float vSeed;

void main() {
  float inf = clamp(uInflate, 0.0, 1.0);
  float infEase = inf * inf * (3.0 - 2.0 * inf);
  vec3 pos = mix(position, aInflatedPos, infEase);
  pos.x += aHemiSign * (0.14 + uExplode * 3.8);

  int idx = int(floor(aRegionId + 0.5));
  float act = 0.0;
  for (int i = 0; i < MAX_REGIONS; i++) {
    if (i == idx) act = uRegionActivity[i];
  }
  vActivity = act;
  vSeed = aSeed;

  // Asynchronous organic cortical firing shimmer
  float twA = 0.5 + 0.5 * sin(uTime * (1.2 + aSeed * 1.9) + aSeed * 43.1);
  float twB = pow(max(0.0, sin(uTime * (0.45 + aSeed * 0.7) + aSeed * 19.7)), 6.0);
  vTwinkle = 0.25 + 0.75 * twA + twB * 0.85;

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  vec4 mvPos = viewMatrix * worldPos;
  gl_Position = projectionMatrix * mvPos;

  float size = aSize * (0.85 + 0.45 * vTwinkle + act * 0.95) * uPixelRatio;
  gl_PointSize = clamp(size * (18.0 / max(-mvPos.z, 2.0)), 1.5, 16.0);
}
`;

const CONSTELLATION_FRAGMENT_SHADER = /* glsl */ `
uniform float uRenderMode;
uniform float uFade;
uniform vec3 uPathwayColor;
uniform vec3 uClipPlanes;
uniform vec3 uClipEnabled;

varying vec3 vWorldPos;
varying float vTwinkle;
varying float vActivity;
varying float vSeed;

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

void main() {
  if (uClipEnabled.x > 0.5 && vWorldPos.x > uClipPlanes.x) discard;
  if (uClipEnabled.y > 0.5 && vWorldPos.y > uClipPlanes.y) discard;
  if (uClipEnabled.z > 0.5 && vWorldPos.z > uClipPlanes.z) discard;

  int mode = int(floor(uRenderMode + 0.5));
  if (mode == 1) discard; // Pure tissue realism hides sparkle constellation

  float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * 8.5);
  float halo = exp(-d * d * 2.4) * 0.42;

  vec3 starCol = toLinear(vec3(0.45, 0.92, 1.0));
  vec3 altCol  = toLinear(vec3(0.84, 0.72, 1.0));
  float modeAlpha = 0.68;

  if (mode == 4) {
    // Aurelia: crisp warm champagne-gold synaptic starlight + sapphire glints
    starCol = toLinear(vec3(1.00, 0.88, 0.52));
    altCol  = toLinear(vec3(0.46, 0.80, 1.00));
    modeAlpha = 0.80;
  } else if (mode == 2) {
    modeAlpha = 0.18;
  } else if (mode == 3) {
    starCol = toLinear(vec3(0.32, 0.92, 1.00));
    altCol  = toLinear(vec3(0.68, 0.48, 1.00));
    modeAlpha = 0.62;
  }

  vec3 base = mix(starCol, altCol, smoothstep(0.68, 0.94, vSeed));
  vec3 col = mix(base, mix(uPathwayColor, toLinear(vec3(1.0, 0.95, 0.76)), 0.45), vActivity * 0.85);
  col *= (0.65 + 0.85 * core + 0.75 * vActivity);

  float alpha = clamp((core + halo) * vTwinkle * modeAlpha * (1.0 + vActivity * 0.9) * uFade, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const OVERLAY_MODE_INT: Record<OverlayMode, number> = {
  none: 0,
  homunculus: 1,
  myelin: 2,
  metabolic: 3,
};

// Authentic T1w/T2w cortical myelin density proxies (0.0 association .. 1.0 primary)
const MYELIN_SCORES: Record<string, number> = {
  pericalcarine: 1.0,
  transversetemporal: 0.96,
  precentral: 0.92,
  postcentral: 0.9,
  paracentral: 0.86,
  cuneus: 0.72,
  lingual: 0.68,
  lateraloccipital: 0.64,
  bankssts: 0.62,
  superiortemporal: 0.56,
  superiorparietal: 0.54,
  isthmuscingulate: 0.52,
  posteriorcingulate: 0.48,
  supramarginal: 0.45,
  precuneus: 0.44,
  caudalmiddlefrontal: 0.42,
  parsopercularis: 0.38,
  fusiform: 0.4,
  inferiortemporal: 0.24,
  middletemporal: 0.28,
  inferiorparietal: 0.3,
  parstriangularis: 0.26,
  parsorbitalis: 0.22,
  superiorfrontal: 0.24,
  rostralmiddlefrontal: 0.16,
  lateralorbitofrontal: 0.18,
  medialorbitofrontal: 0.16,
  rostralanteriorcingulate: 0.18,
  caudalanteriorcingulate: 0.26,
  frontalpole: 0.12,
  temporalpole: 0.1,
  entorhinal: 0.15,
  parahippocampal: 0.22,
  insula: 0.22,
};

// Resting-state FDG-PET relative glucose metabolism baseline
const METABOLIC_BASELINE: Record<string, number> = {
  posteriorcingulate: 0.9,
  precuneus: 0.88,
  pericalcarine: 0.86,
  cuneus: 0.76,
  lingual: 0.72,
  lateraloccipital: 0.7,
  inferiorparietal: 0.74,
  superiorparietal: 0.68,
  rostralmiddlefrontal: 0.72,
  superiorfrontal: 0.7,
  caudalmiddlefrontal: 0.66,
  precentral: 0.68,
  postcentral: 0.64,
  superiortemporal: 0.62,
  middletemporal: 0.6,
  supramarginal: 0.64,
  medialorbitofrontal: 0.66,
  lateralorbitofrontal: 0.56,
  parsopercularis: 0.62,
  parstriangularis: 0.6,
  caudalanteriorcingulate: 0.66,
  rostralanteriorcingulate: 0.64,
  isthmuscingulate: 0.74,
  insula: 0.62,
  fusiform: 0.58,
  paracentral: 0.56,
  transversetemporal: 0.72,
  bankssts: 0.54,
  parsorbitalis: 0.52,
  frontalpole: 0.56,
  inferiortemporal: 0.44,
  parahippocampal: 0.42,
  entorhinal: 0.36,
  temporalpole: 0.38,
};

function normalizeBaseUrl(raw: string | undefined): string {
  if (!raw || raw === '') return '/';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

function classifySubcortical(
  id: string,
): 'subcortical' | 'cerebellum' | 'brainstem' | 'ventricles' {
  if (id.includes('cerebellum')) return 'cerebellum';
  if (id === 'brainstem') return 'brainstem';
  if (id === 'ventricles') return 'ventricles';
  return 'subcortical';
}

function formatShortLabel(id: string): string {
  const entry = STRUCTURES_BY_ID[id];
  if (entry) {
    // Keep floating 3D badges compact & crisp
    return entry.name
      .replace(/^Left /, 'L. ')
      .replace(/^Right /, 'R. ')
      .replace(/ \(.*\)$/, '');
  }
  return id.replace(/_/g, ' ');
}

export class MacroBrainScene implements SceneController {
  public readonly group = new THREE.Group();
  public isReady = false;
  public loadError: string | null = null;

  private disposed = false;
  private manifest: BrainAssetManifest | null = null;
  private regionIds: string[] = [];
  private regionIndexMap = new Map<string, number>();

  private hemis: HemisphereBundle[] = [];
  private subcortical: SubcorticalMeshHandle[] = [];
  private subcorticalById = new Map<string, SubcorticalMeshHandle>();
  private tractography: TractographyResult | null = null;
  private vasculature: VasculatureResult | null = null;
  private constellation: THREE.Points | null = null;
  private constellationMat: THREE.ShaderMaterial | null = null;

  private placeholderGroup = new THREE.Group();
  private placeholderMats: THREE.Material[] = [];

  private loadReveal = 0;
  private currentFade = 1;
  private lastState: BrainAppState | null = null;

  // Clip plane state in world cm for shader & CPU raycast rejection
  private clipPlanesVec = new THREE.Vector3(999, 999, 999);
  private clipEnabledVec = new THREE.Vector3(0, 0, 0);

  // Reusable scratch objects (zero per-frame GC churn)
  private pathwayColor = new THREE.Color('#47e6ff');
  private activeRegionIds = new Set<string>();
  private dimRegionIds = new Set<string>();
  private activeTractIds = new Set<string>();
  private smoothRegionActivity = new Float32Array(MAX_CORTICAL_REGIONS);
  private smoothSubActivity = new Map<string, number>();
  private smoothInflate = 0;
  private smoothExplode = 0;
  private smoothOpacity = 0.86;
  private smoothCortexBlendMode = -1;

  constructor() {
    this.group.name = 'macro_brain_scene';
    this.buildPlaceholder();
    void this.loadAssets();
  }

  private buildPlaceholder(): void {
    this.placeholderGroup.name = 'macro_loading_halo';
    const outerGeo = new THREE.IcosahedronGeometry(5.6, 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#4de2ff',
      wireframe: true,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.scale.set(1.06, 0.94, 1.24);
    this.placeholderGroup.add(outer);

    const ringGeo = new THREE.TorusGeometry(6.8, 0.035, 8, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#8e7dff',
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.42;
    this.placeholderGroup.add(ring);

    this.placeholderMats.push(outerMat, ringMat);
    this.group.add(this.placeholderGroup);
  }

  private async loadAssets(): Promise<void> {
    try {
      const baseUrl = `${normalizeBaseUrl(import.meta.env.BASE_URL)}assets/brain/`;
      const manifestRes = await fetch(`${baseUrl}manifest.json`);
      if (!manifestRes.ok) {
        throw new Error(`Failed to fetch manifest.json (${manifestRes.status})`);
      }
      const manifest = (await manifestRes.json()) as BrainAssetManifest;
      if (this.disposed) return;

      const [lhBuf, rhBuf, subBuf] = await Promise.all([
        fetch(`${baseUrl}${manifest.hemispheres.lh.file}`).then((r) => {
          if (!r.ok) throw new Error(`Failed to load ${manifest.hemispheres.lh.file}`);
          return r.arrayBuffer();
        }),
        fetch(`${baseUrl}${manifest.hemispheres.rh.file}`).then((r) => {
          if (!r.ok) throw new Error(`Failed to load ${manifest.hemispheres.rh.file}`);
          return r.arrayBuffer();
        }),
        fetch(`${baseUrl}${manifest.subcortical.file}`).then((r) => {
          if (!r.ok) throw new Error(`Failed to load ${manifest.subcortical.file}`);
          return r.arrayBuffer();
        }),
      ]);

      if (this.disposed) return;

      this.manifest = manifest;
      this.regionIds = manifest.corticalRegionIds;
      this.regionIndexMap.clear();
      this.regionIds.forEach((id, idx) => this.regionIndexMap.set(id, idx));

      // Build cortical hemispheres
      const lh = this.buildHemisphere('lh', 1, manifest.hemispheres.lh, lhBuf);
      const rh = this.buildHemisphere('rh', -1, manifest.hemispheres.rh, rhBuf);
      this.hemis.push(lh, rh);

      // Build 19 real MRI subcortical/cerebellar/ventricular meshes
      for (const info of Object.values(manifest.subcortical.structures)) {
        const handle = this.buildSubcorticalMesh(info, subBuf);
        this.subcortical.push(handle);
        this.subcorticalById.set(handle.id, handle);
        this.smoothSubActivity.set(handle.id, 0);
        this.group.add(handle.mesh);
      }

      // Build anchored anatomical micro-landmarks (Fornix, Hypothalamus, Pituitary, Pineal)
      const micro = buildMicroLandmarks(manifest, (id) => {
        const mat = createSubcorticalMaterial(getPaletteForSubcortical(id));
        return mat;
      });
      for (const item of micro.meshes) {
        item.mesh.renderOrder = 4;
        this.installClipAwareRaycast(item.mesh);
        const handle: SubcorticalMeshHandle = {
          id: item.id,
          name: item.name,
          category: 'subcortical',
          mesh: item.mesh,
          material: item.mesh.material as THREE.ShaderMaterial,
          centroid: item.centroid,
        };
        this.subcortical.push(handle);
        this.subcorticalById.set(handle.id, handle);
        this.smoothSubActivity.set(handle.id, 0);
        this.group.add(item.mesh);
      }

      // Build ~900 bundled DTI white-matter tract ribbons
      this.tractography = buildTractography(manifest);
      this.group.add(this.tractography.group);

      // Build Circle of Willis + cortical surface-hugging pial arterial trees
      this.vasculature = buildVasculature(
        manifest,
        lh.pialPositions,
        lh.pialNormals,
        rh.pialPositions,
        rh.pialNormals,
      );
      this.group.add(this.vasculature.group);

      // Build ~1,100-node Cortical Synaptic Constellation starlight field along gyral crowns
      this.buildConstellation(lh, rh);

      this.isReady = true;
    } catch (err) {
      if (this.disposed) return;
      this.loadError = err instanceof Error ? err.message : String(err);
      console.error('[MacroBrainScene] Failed to load brain assets:', err);
    }
  }

  private buildHemisphere(
    hemi: 'lh' | 'rh',
    sign: 1 | -1,
    info: HemisphereAssetInfo,
    buf: ArrayBuffer,
  ): HemisphereBundle {
    const vCount = info.vertexCount;
    const o = info.offsets;

    // Copy slices cleanly onto standalone typed arrays so WebGL attributes remain valid
    const pialPositions = new Float32Array(buf, o.pialPositions, vCount * 3);
    const inflatedPositions = new Float32Array(buf, o.inflatedPositions, vCount * 3);
    const pialNormals = new Int8Array(buf, o.pialNormals, vCount * 3);
    const inflatedNormals = new Int8Array(buf, o.inflatedNormals, vCount * 3);
    const sulc = new Uint8Array(buf, o.sulc, vCount);
    const curv = new Uint8Array(buf, o.curv, vCount);
    const regionIds = new Uint8Array(buf, o.regionId, vCount);
    const indices =
      info.indexType === 'uint32'
        ? new Uint32Array(buf, o.indices, info.indexCount)
        : new Uint16Array(buf, o.indices, info.indexCount);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pialPositions, 3));
    geometry.setAttribute('aInflatedPos', new THREE.BufferAttribute(inflatedPositions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(pialNormals, 3, true));
    geometry.setAttribute(
      'aInflatedNormal',
      new THREE.BufferAttribute(inflatedNormals, 3, true),
    );
    geometry.setAttribute('aSulc', new THREE.BufferAttribute(sulc, 1, true));
    geometry.setAttribute('aCurv', new THREE.BufferAttribute(curv, 1, true));
    geometry.setAttribute('aRegionId', new THREE.BufferAttribute(regionIds, 1, false));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const uniforms = createDefaultCortexUniforms(sign);
    // Populate Desikan-Killiany region palettes, myelin, homunculus & FDG-PET baselines
    for (let i = 0; i < Math.min(this.regionIds.length, MAX_CORTICAL_REGIONS); i++) {
      const rId = this.regionIds[i];
      const hex = CORTICAL_REGION_COLORS[rId] ?? '#6f89b8';
      uniforms.uRegionColors.value[i].set(hex);
      uniforms.uRegionMyelin.value[i] = MYELIN_SCORES[rId] ?? 0.25;
      uniforms.uRegionMetabolic.value[i] = METABOLIC_BASELINE[rId] ?? 0.42;
      if (rId === 'precentral' || rId === 'paracentral') {
        uniforms.uRegionHomunculus.value[i] = 1.0;
      } else if (rId === 'postcentral') {
        uniforms.uRegionHomunculus.value[i] = 2.0;
      } else {
        uniforms.uRegionHomunculus.value[i] = 0.0;
      }
    }

    const mats = createCortexMaterials(uniforms);

    const depthPrepass = new THREE.Mesh(geometry, mats.depthPrepass);
    depthPrepass.name = `cortex_${hemi}_depth_prepass`;
    depthPrepass.renderOrder = 10;
    depthPrepass.frustumCulled = false;

    const frontShaded = new THREE.Mesh(geometry, mats.frontShaded);
    frontShaded.name = `cortex_${hemi}`;
    frontShaded.renderOrder = 11;
    frontShaded.frustumCulled = false;
    frontShaded.userData = { groupType: 'cortex', hemi, hemiSign: sign };
    this.installClipAwareRaycast(frontShaded, sign);

    const backShaded = new THREE.Mesh(geometry, mats.backShaded);
    backShaded.name = `cortex_${hemi}_back`;
    backShaded.renderOrder = 2;
    backShaded.frustumCulled = false;

    this.group.add(backShaded);
    this.group.add(depthPrepass);
    this.group.add(frontShaded);

    return {
      hemi,
      sign,
      geometry,
      uniforms,
      depthPrepass,
      frontShaded,
      backShaded,
      pialPositions,
      inflatedPositions,
      pialNormals,
      inflatedNormals,
      regionIds,
    };
  }

  private buildConstellation(lh: HemisphereBundle, rh: HemisphereBundle): void {
    const targetPerHemi = 550;
    const pList: number[] = [];
    const infList: number[] = [];
    const rList: number[] = [];
    const hList: number[] = [];
    const seedList: number[] = [];
    const sizeList: number[] = [];

    let rngState = 90210;
    const rand = (): number => {
      rngState = (rngState * 1664525 + 1013904223) >>> 0;
      return rngState / 4294967296;
    };

    for (const h of [lh, rh]) {
      const sulcAttr = h.geometry.getAttribute('aSulc') as THREE.BufferAttribute;
      const sulcArr = sulcAttr.array as Uint8Array;
      const candidates: number[] = [];
      for (let i = 0; i < sulcArr.length; i++) {
        // Sample exposed gyral crown vertices (sulc < 0.35 -> < 90 in uint8)
        if (sulcArr[i] < 90 && h.regionIds[i] !== 0) {
          candidates.push(i);
        }
      }
      if (candidates.length === 0) continue;

      const step = Math.max(1, candidates.length / targetPerHemi);
      for (let k = 0; k < targetPerHemi; k++) {
        const idx = candidates[Math.min(candidates.length - 1, Math.floor(k * step + rand() * step * 0.65))];
        // Offset infinitesimally outward along pial normal so sparkles float cleanly on ridges
        const nx = h.pialNormals[idx * 3] / 127;
        const ny = h.pialNormals[idx * 3 + 1] / 127;
        const nz = h.pialNormals[idx * 3 + 2] / 127;
        const lift = 0.04 + rand() * 0.08;
        pList.push(
          h.pialPositions[idx * 3] + nx * lift,
          h.pialPositions[idx * 3 + 1] + ny * lift,
          h.pialPositions[idx * 3 + 2] + nz * lift,
        );
        const inx = h.inflatedNormals[idx * 3] / 127;
        const iny = h.inflatedNormals[idx * 3 + 1] / 127;
        const inz = h.inflatedNormals[idx * 3 + 2] / 127;
        infList.push(
          h.inflatedPositions[idx * 3] + inx * lift,
          h.inflatedPositions[idx * 3 + 1] + iny * lift,
          h.inflatedPositions[idx * 3 + 2] + inz * lift,
        );
        rList.push(h.regionIds[idx]);
        hList.push(h.sign);
        seedList.push(rand());
        sizeList.push(1.8 + Math.pow(rand(), 2.2) * 3.8);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pList, 3));
    geo.setAttribute('aInflatedPos', new THREE.Float32BufferAttribute(infList, 3));
    geo.setAttribute('aRegionId', new THREE.Float32BufferAttribute(rList, 1));
    geo.setAttribute('aHemiSign', new THREE.Float32BufferAttribute(hList, 1));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seedList, 1));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizeList, 1));
    geo.computeBoundingSphere();

    const actArr = new Array<number>(MAX_CORTICAL_REGIONS).fill(0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: CONSTELLATION_VERTEX_SHADER,
      fragmentShader: CONSTELLATION_FRAGMENT_SHADER,
      uniforms: {
        uInflate: { value: 0 },
        uExplode: { value: 0 },
        uTime: { value: 0 },
        uRegionActivity: { value: actArr },
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2) },
        uRenderMode: { value: 0 },
        uFade: { value: 0 },
        uPathwayColor: { value: new THREE.Color('#47e6ff') },
        uClipPlanes: { value: new THREE.Vector3(999, 999, 999) },
        uClipEnabled: { value: new THREE.Vector3(0, 0, 0) },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });

    const pts = new THREE.Points(geo, mat);
    pts.name = 'cortical_constellation';
    pts.renderOrder = 12;
    pts.frustumCulled = false;
    this.constellation = pts;
    this.constellationMat = mat;
    this.group.add(pts);
  }

  private buildSubcorticalMesh(
    info: SubcorticalAssetInfo,
    buf: ArrayBuffer,
  ): SubcorticalMeshHandle {
    const vCount = info.vertexCount;
    const positions = new Float32Array(buf, info.offsets.positions, vCount * 3);
    const normals = new Int8Array(buf, info.offsets.normals, vCount * 3);
    const indices =
      info.indexType === 'uint32'
        ? new Uint32Array(buf, info.offsets.indices, info.indexCount)
        : new Uint16Array(buf, info.offsets.indices, info.indexCount);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3, true));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const palette = getPaletteForSubcortical(info.id);
    const material = createSubcorticalMaterial(palette);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = info.id;
    const category = classifySubcortical(info.id);
    mesh.renderOrder = category === 'ventricles' ? 5 : 4;
    mesh.userData = { structureId: info.id, groupType: category };
    this.installClipAwareRaycast(mesh);

    return {
      id: info.id,
      name: info.name,
      category,
      mesh,
      material,
      centroid: new THREE.Vector3(
        info.centroid[0],
        info.centroid[1],
        info.centroid[2],
      ),
    };
  }

  private installClipAwareRaycast(mesh: THREE.Mesh, hemiSign = 0): void {
    const baseRaycast = THREE.Mesh.prototype.raycast;
    const scene = this;
    mesh.raycast = function (
      raycaster: THREE.Raycaster,
      intersects: THREE.Intersection[],
    ): void {
      // Shift ray temporarily opposite to hemisphere gap + explode for exact cortex hit testing
      const explodeOffset =
        hemiSign !== 0 ? hemiSign * (0.14 + scene.smoothExplode * 3.8) : 0;
      const startLen = intersects.length;

      if (explodeOffset !== 0) {
        const origOriginX = raycaster.ray.origin.x;
        raycaster.ray.origin.x -= explodeOffset;
        baseRaycast.call(this, raycaster, intersects);
        raycaster.ray.origin.x = origOriginX;
        for (let i = startLen; i < intersects.length; i++) {
          intersects[i].point.x += explodeOffset;
        }
      } else {
        baseRaycast.call(this, raycaster, intersects);
      }

      // Filter out hits lying beyond active dissection clip planes
      if (
        scene.clipEnabledVec.x > 0.5 ||
        scene.clipEnabledVec.y > 0.5 ||
        scene.clipEnabledVec.z > 0.5
      ) {
        for (let i = intersects.length - 1; i >= startLen; i--) {
          const p = intersects[i].point;
          if (
            (scene.clipEnabledVec.x > 0.5 && p.x > scene.clipPlanesVec.x) ||
            (scene.clipEnabledVec.y > 0.5 && p.y > scene.clipPlanesVec.y) ||
            (scene.clipEnabledVec.z > 0.5 && p.z > scene.clipPlanesVec.z)
          ) {
            intersects.splice(i, 1);
          }
        }
      }
    };
  }

  private updateClipUniforms(state: BrainAppState): void {
    const bbox = this.manifest?.globalBoundingBox ?? {
      min: [-7.0, -8.8, -8.4],
      max: [7.0, 6.2, 9.1],
    };
    const pad = 0.25;
    const explodePad = 0.14 + this.smoothExplode * 3.8;

    const ex = state.clipPlanes.sagittal < 0.995 ? 1 : 0;
    const ey = state.clipPlanes.axial < 0.995 ? 1 : 0;
    const ez = state.clipPlanes.coronal < 0.995 ? 1 : 0;

    // Map [-1, 1] -> [min, max] so 0 slices directly through the midline
    const cutX = ex
      ? THREE.MathUtils.lerp(bbox.min[0] - explodePad, bbox.max[0] + explodePad + pad, (state.clipPlanes.sagittal + 1) * 0.5)
      : 999;
    const cutY = ey
      ? THREE.MathUtils.lerp(bbox.min[1], bbox.max[1] + pad, (state.clipPlanes.axial + 1) * 0.5)
      : 999;
    const cutZ = ez
      ? THREE.MathUtils.lerp(bbox.min[2], bbox.max[2] + pad, (state.clipPlanes.coronal + 1) * 0.5)
      : 999;

    this.clipEnabledVec.set(ex, ey, ez);
    this.clipPlanesVec.set(cutX, cutY, cutZ);
  }

  public update(dt: number, elapsed: number, state: BrainAppState): void {
    this.lastState = state;
    const clampedDt = Math.min(Math.max(dt, 0.001), 0.1);

    // Smooth loading halo cross-fade
    if (!this.isReady) {
      this.placeholderGroup.visible = this.currentFade > 0.01;
      this.placeholderGroup.rotation.y = elapsed * 0.22;
      this.placeholderGroup.rotation.x = Math.sin(elapsed * 0.35) * 0.08;
      for (let i = 0; i < this.placeholderMats.length; i++) {
        const m = this.placeholderMats[i] as THREE.MeshBasicMaterial;
        m.opacity = (i === 0 ? 0.14 : 0.24) * this.currentFade;
      }
      return;
    }

    if (this.loadReveal < 1) {
      this.loadReveal = Math.min(1, this.loadReveal + clampedDt * 1.65);
      const rem = 1 - this.loadReveal;
      this.placeholderGroup.visible = rem > 0.02;
      this.placeholderGroup.scale.setScalar(1 + this.loadReveal * 0.16);
      for (let i = 0; i < this.placeholderMats.length; i++) {
        const m = this.placeholderMats[i] as THREE.MeshBasicMaterial;
        m.opacity = (i === 0 ? 0.14 : 0.24) * rem * this.currentFade;
      }
    } else if (this.placeholderGroup.visible) {
      this.placeholderGroup.visible = false;
    }

    const revealEase = this.loadReveal * this.loadReveal * (3 - 2 * this.loadReveal);
    const effFade = this.currentFade * revealEase;

    // Smooth slider interpolation
    const lerpRate = 1 - Math.exp(-clampedDt * 8.5);
    this.smoothInflate = THREE.MathUtils.lerp(this.smoothInflate, state.inflateAmount, lerpRate);
    this.smoothExplode = THREE.MathUtils.lerp(this.smoothExplode, state.explodeAmount, lerpRate);
    this.smoothOpacity = THREE.MathUtils.lerp(this.smoothOpacity, state.cortexOpacity, lerpRate);

    this.updateClipUniforms(state);

    const renderModeInt = RENDER_MODE_INT[state.renderMode] ?? 0;
    const overlayModeInt = OVERLAY_MODE_INT[state.overlayMode] ?? 0;

    // Active pathway step mapping
    this.activeRegionIds.clear();
    this.dimRegionIds.clear();
    this.activeTractIds.clear();
    const pathway = getPathwayById(state.activePathwayId);
    if (pathway) {
      this.pathwayColor.set(pathway.color);
      pathway.steps.forEach((step, idx) => {
        const isCurrent = idx === state.activePathwayStepIndex % pathway.steps.length;
        for (const rId of step.regionIds) {
          if (isCurrent) this.activeRegionIds.add(rId);
          else this.dimRegionIds.add(rId);
        }
        if (isCurrent) {
          for (const tId of step.tractIds) this.activeTractIds.add(tId);
        }
      });
    }

    // Smooth cortical region activity array
    for (let i = 0; i < Math.min(this.regionIds.length, MAX_CORTICAL_REGIONS); i++) {
      const rId = this.regionIds[i];
      const target = this.activeRegionIds.has(rId)
        ? 1.0
        : this.dimRegionIds.has(rId)
          ? 0.22
          : 0.0;
      this.smoothRegionActivity[i] = THREE.MathUtils.lerp(
        this.smoothRegionActivity[i],
        target,
        lerpRate,
      );
    }

    // Selected & hovered cortical region indices
    const selId = state.selectedStructureId === 'corpus_callosum'
      ? 'corpus_callosum'
      : state.selectedStructureId;
    const hovId = state.hoveredStructureId;
    const selRegIdx = selId && this.regionIndexMap.has(selId) ? this.regionIndexMap.get(selId)! : -1;
    const hovRegIdx = hovId && this.regionIndexMap.has(hovId) ? this.regionIndexMap.get(hovId)! : -1;

    // Two-pass translucent glass depth trick when effective opacity < 0.92 or fading/connectome
    const isClipped =
      this.clipEnabledVec.x > 0.5 ||
      this.clipEnabledVec.y > 0.5 ||
      this.clipEnabledVec.z > 0.5;
    const useGlassTwoPass =
      renderModeInt === 3 || this.smoothOpacity < 0.92 || effFade < 0.99;

    const blendKey = useGlassTwoPass ? 1 : 0;
    const needMatUpdate = this.smoothCortexBlendMode !== blendKey;
    this.smoothCortexBlendMode = blendKey;

    for (const h of this.hemis) {
      const layerVis = h.hemi === 'lh' ? state.layers.cortexLH : state.layers.cortexRH;
      const u = h.uniforms;
      u.uTime.value = elapsed;
      u.uInflate.value = this.smoothInflate;
      u.uExplode.value = this.smoothExplode;
      u.uOpacity.value = this.smoothOpacity;
      u.uRenderMode.value = renderModeInt;
      u.uOverlayMode.value = overlayModeInt;
      u.uClipPlanes.value.copy(this.clipPlanesVec);
      u.uClipEnabled.value.copy(this.clipEnabledVec);
      u.uSelectedRegion.value = selRegIdx;
      u.uHoveredRegion.value = hovRegIdx;
      u.uSelectedHemi.value = 0;
      u.uHoveredHemi.value = 0;
      u.uPathwayColor.value.copy(this.pathwayColor);
      u.uFade.value = effFade;
      for (let i = 0; i < MAX_CORTICAL_REGIONS; i++) {
        u.uRegionActivity.value[i] = this.smoothRegionActivity[i];
      }

      const visible = layerVis && effFade > 0.005;
      h.frontShaded.visible = visible;
      h.depthPrepass.visible = visible && useGlassTwoPass;
      h.backShaded.visible =
        visible && (isClipped || this.smoothOpacity < 0.72 || renderModeInt === 3);

      if (needMatUpdate) {
        const frontMat = h.frontShaded.material as THREE.ShaderMaterial;
        frontMat.transparent = useGlassTwoPass;
        frontMat.depthWrite = !useGlassTwoPass;
        frontMat.needsUpdate = true;
      }
    }

    // Update subcortical nuclei, cerebellum, brainstem, ventricles, and micro-landmarks
    const inflateSubFade = Math.max(0.25, 1.0 - Math.max(0, this.smoothInflate - 0.55) * 1.4);
    for (const s of this.subcortical) {
      let layerVis = state.layers.subcortical;
      if (s.category === 'cerebellum') layerVis = state.layers.cerebellum;
      else if (s.category === 'brainstem') layerVis = state.layers.brainstem;
      else if (s.category === 'ventricles') layerVis = state.layers.ventricles;

      s.mesh.visible = layerVis && effFade > 0.005;
      const u = s.material.uniforms;
      u.uTime.value = elapsed;
      u.uRenderMode.value = renderModeInt;
      u.uClipPlanes.value.copy(this.clipPlanesVec);
      u.uClipEnabled.value.copy(this.clipEnabledVec);
      u.uSelected.value = selId === s.id ? 1 : 0;
      u.uHovered.value = hovId === s.id ? 1 : 0;
      const targetAct = this.activeRegionIds.has(s.id)
        ? 1.0
        : this.dimRegionIds.has(s.id)
          ? 0.25
          : 0.0;
      const nextAct = THREE.MathUtils.lerp(
        this.smoothSubActivity.get(s.id) ?? 0,
        targetAct,
        lerpRate,
      );
      this.smoothSubActivity.set(s.id, nextAct);
      u.uActivity.value = nextAct;
      u.uPathwayColor.value.copy(this.pathwayColor);
      u.uFade.value = effFade * (s.category === 'cerebellum' || s.category === 'brainstem' ? 1 : inflateSubFade);

      const isGemMode = renderModeInt === 0 || renderModeInt === 4;
      const isTranslucentCore = s.id === 'corpus_callosum' || s.id === 'fornix';
      const needSubTrans =
        s.category === 'ventricles' ||
        renderModeInt === 3 ||
        (isGemMode && (s.category === 'subcortical' || isTranslucentCore)) ||
        effFade < 0.99;
      const wantDepthWrite =
        !needSubTrans ||
        (s.category !== 'ventricles' &&
          renderModeInt !== 3 &&
          !isTranslucentCore &&
          effFade >= 0.99);
      if (s.material.transparent !== needSubTrans || s.material.depthWrite !== wantDepthWrite) {
        s.material.transparent = needSubTrans;
        s.material.depthWrite = wantDepthWrite;
        s.material.needsUpdate = true;
      }
      // Draw translucent corpus callosum/fornix at renderOrder 5 (before tracts=6)
      // so spun-gold & DTI fibers shimmer visibly through the commissural glass arch!
      if (isTranslucentCore && (isGemMode || renderModeInt === 3)) {
        s.mesh.renderOrder = 5;
      } else {
        s.mesh.renderOrder = s.category === 'ventricles' ? 5 : 4;
      }
    }

    // Update DTI white-matter tractography
    if (this.tractography) {
      this.tractography.group.visible = state.layers.tracts && effFade > 0.005;
      this.tractography.setClip(this.clipPlanesVec, this.clipEnabledVec);
      this.tractography.update(
        elapsed,
        renderModeInt,
        effFade,
        selId,
        hovId,
        this.activeTractIds,
        this.pathwayColor,
        this.smoothExplode,
        this.smoothInflate,
      );
    }

    // Update Circle of Willis & surface-hugging pial arterial trees
    if (this.vasculature) {
      this.vasculature.setClip(this.clipPlanesVec, this.clipEnabledVec);
      this.vasculature.update(
        elapsed,
        renderModeInt,
        state.layers.vasculature ? effFade : 0,
        this.smoothExplode,
        this.smoothInflate,
      );
    }

    // Update Cortical Synaptic Constellation sparkle field
    if (this.constellation && this.constellationMat) {
      this.constellation.visible =
        renderModeInt !== 1 &&
        (state.layers.cortexLH || state.layers.cortexRH) &&
        effFade > 0.01;
      const cu = this.constellationMat.uniforms;
      cu.uInflate.value = this.smoothInflate;
      cu.uExplode.value = this.smoothExplode;
      cu.uTime.value = elapsed;
      cu.uRenderMode.value = renderModeInt;
      cu.uFade.value = effFade;
      cu.uPathwayColor.value.copy(this.pathwayColor);
      cu.uClipPlanes.value.copy(this.clipPlanesVec);
      cu.uClipEnabled.value.copy(this.clipEnabledVec);
      const act = cu.uRegionActivity.value as number[];
      for (let i = 0; i < MAX_CORTICAL_REGIONS; i++) {
        act[i] = this.smoothRegionActivity[i];
      }
    }
  }

  public setFade(alpha: number): void {
    this.currentFade = THREE.MathUtils.clamp(alpha, 0, 1);
    this.group.visible = this.currentFade > 0.002;
  }

  public getPickables(): THREE.Object3D[] {
    if (!this.isReady) return [];
    const state = this.lastState;
    const out: THREE.Object3D[] = [];

    // Prioritize inner nuclei & DTI tracts when cortex is ghosted (Connectome mode or ultra-translucent)
    const cortexGhost =
      state != null &&
      (state.renderMode === 'connectome' || state.cortexOpacity < 0.22);

    if (!cortexGhost) {
      for (const h of this.hemis) {
        if (h.frontShaded.visible) out.push(h.frontShaded);
      }
    }

    for (const s of this.subcortical) {
      if (s.mesh.visible) out.push(s.mesh);
    }

    if (this.tractography && this.tractography.group.visible) {
      for (const p of this.tractography.pickables) {
        out.push(p);
      }
    }

    return out;
  }

  public resolvePick(hit: THREE.Intersection): string | null {
    const obj = hit.object;
    const data = obj.userData as {
      groupType?: string;
      structureId?: string;
      hemi?: 'lh' | 'rh';
    };

    if (data.groupType === 'cortex' && data.hemi && hit.face) {
      const h = this.hemis.find((item) => item.hemi === data.hemi);
      if (!h) return null;

      // Pick the vertex among triangle corners closest to exact hit point for sharp borders
      const ia = hit.face.a;
      const ib = hit.face.b;
      const ic = hit.face.c;
      const inf = this.smoothInflate;
      const arrP = h.pialPositions;
      const arrI = h.inflatedPositions;
      const shiftX = h.sign * (0.14 + this.smoothExplode * 3.8);

      const distSqToVert = (idx: number): number => {
        const px = THREE.MathUtils.lerp(arrP[idx * 3], arrI[idx * 3], inf) + shiftX;
        const py = THREE.MathUtils.lerp(arrP[idx * 3 + 1], arrI[idx * 3 + 1], inf);
        const pz = THREE.MathUtils.lerp(arrP[idx * 3 + 2], arrI[idx * 3 + 2], inf);
        const dx = hit.point.x - px;
        const dy = hit.point.y - py;
        const dz = hit.point.z - pz;
        return dx * dx + dy * dy + dz * dz;
      };

      const da = distSqToVert(ia);
      const db = distSqToVert(ib);
      const dc = distSqToVert(ic);
      const nearest = da <= db && da <= dc ? ia : db <= dc ? ib : ic;
      const rawIdx = h.regionIds[nearest];
      const rawId = this.regionIds[rawIdx];
      if (!rawId || rawId === 'unknown') return null;
      if (rawId === 'corpuscallosum') return 'corpus_callosum';
      return rawId;
    }

    if (data.structureId) {
      return data.structureId;
    }

    return null;
  }

  public getDiveTarget(regionId?: string): DiveTarget {
    if (!this.manifest) {
      return {
        position: new THREE.Vector3(4.2, 2.5, 1.2),
        normal: new THREE.Vector3(0.75, 0.52, 0.38).normalize(),
      };
    }

    const targetId = regionId || 'precentral';

    // Check subcortical / micro-landmark first
    const sub = this.subcorticalById.get(targetId);
    if (sub) {
      return {
        position: sub.centroid.clone(),
        normal: new THREE.Vector3(0.7, 0.35, 0.6).normalize(),
      };
    }

    // Check tracts
    if (this.tractography) {
      const tr = this.tractography.tracts.find((t) => t.id === targetId);
      if (tr) {
        return {
          position: tr.centroid.clone(),
          normal: new THREE.Vector3(0.7, 0.4, 0.58).normalize(),
        };
      }
    }

    // Cortical region surface vertex + outward normal (prefer LH facing default hero camera)
    const lhBundle = this.hemis.find((h) => h.hemi === 'lh');
    const regIdx = this.regionIndexMap.get(targetId);
    const centroid =
      this.manifest.regionCentroids.lh[targetId] ??
      this.manifest.regionCentroids.lh.precentral ??
      [4.0, 2.7, 0.6];

    if (lhBundle && regIdx !== undefined) {
      const targetPos = new THREE.Vector3(centroid[0], centroid[1], centroid[2]);
      const pArr = lhBundle.pialPositions;
      const nArr = lhBundle.pialNormals;
      const rArr = lhBundle.regionIds;
      let bestDistSq = Infinity;
      let bestIdx = -1;
      for (let i = 0; i < rArr.length; i++) {
        if (rArr[i] !== regIdx) continue;
        const dx = pArr[i * 3] - targetPos.x;
        const dy = pArr[i * 3 + 1] - targetPos.y;
        const dz = pArr[i * 3 + 2] - targetPos.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const shiftX = lhBundle.sign * (0.14 + this.smoothExplode * 3.8);
        const pos = new THREE.Vector3(
          pArr[bestIdx * 3] + shiftX,
          pArr[bestIdx * 3 + 1],
          pArr[bestIdx * 3 + 2],
        );
        const normal = new THREE.Vector3(
          nArr[bestIdx * 3] / 127,
          nArr[bestIdx * 3 + 1] / 127,
          nArr[bestIdx * 3 + 2] / 127,
        ).normalize();
        return { position: pos, normal };
      }
    }

    return {
      position: new THREE.Vector3(centroid[0], centroid[1], centroid[2]),
      normal: new THREE.Vector3(0.75, 0.48, 0.45).normalize(),
    };
  }

  public getLabelAnchors(state: BrainAppState): LabelAnchor[] {
    if (!this.isReady || !this.manifest || !state.layers.labels) return [];

    const anchors: LabelAnchor[] = [];
    const lhShift = 0.14 + this.smoothExplode * 3.8;
    const isInteriorView =
      state.renderMode === 'connectome' ||
      state.cortexOpacity < 0.55 ||
      state.clipPlanes.sagittal < 0.9 ||
      state.clipPlanes.coronal < 0.9 ||
      state.clipPlanes.axial < 0.9;

    const pushCortical = (id: string, hemi: 'lh' | 'rh' = 'lh'): void => {
      if (hemi === 'lh' && !state.layers.cortexLH) return;
      if (hemi === 'rh' && !state.layers.cortexRH) return;
      const c = this.manifest!.regionCentroids[hemi][id];
      if (!c) return;
      const shift = hemi === 'lh' ? lhShift : -lhShift;
      anchors.push({
        id,
        name: formatShortLabel(id),
        position: new THREE.Vector3(c[0] + shift, c[1], c[2]),
        category: 'cortical',
      });
    };

    const pushSub = (id: string): void => {
      const s = this.subcorticalById.get(id);
      if (!s || !s.mesh.visible) return;
      anchors.push({
        id,
        name: formatShortLabel(id),
        position: s.centroid.clone(),
        category: 'subcortical',
      });
    };

    if (isInteriorView) {
      pushSub('corpus_callosum');
      pushSub('left_thalamus');
      pushSub('left_hippocampus');
      pushSub('left_amygdala');
      pushSub('left_caudate');
      pushSub('brainstem');
      pushSub('left_cerebellum');
      if (this.tractography && state.layers.tracts) {
        const ccT = this.tractography.tracts.find((t) => t.id === 'tract_corpus_callosum');
        const arcT = this.tractography.tracts.find((t) => t.id === 'tract_arcuate');
        if (ccT) {
          anchors.push({
            id: ccT.id,
            name: 'Corpus Callosum Tract',
            position: ccT.centroid.clone().add(new THREE.Vector3(0, 0.9, 0.3)),
            category: 'tract',
          });
        }
        if (arcT) {
          anchors.push({
            id: arcT.id,
            name: 'Arcuate Fasciculus',
            position: arcT.centroid.clone(),
            category: 'tract',
          });
        }
      }
    } else {
      pushCortical('precentral', 'lh');
      pushCortical('postcentral', 'lh');
      pushCortical('frontalpole', 'lh');
      pushCortical('parsopercularis', 'lh');
      pushCortical('superiortemporal', 'lh');
      pushCortical('pericalcarine', 'lh');
      pushCortical('inferiorparietal', 'lh');
      pushSub('left_cerebellum');
      pushSub('brainstem');
    }

    // Always include selected structure if not already present
    const selId = state.selectedStructureId;
    if (selId && !anchors.some((a) => a.id === selId)) {
      if (this.subcorticalById.has(selId)) {
        pushSub(selId);
      } else if (this.manifest.regionCentroids.lh[selId]) {
        pushCortical(selId, 'lh');
      } else if (this.tractography) {
        const tr = this.tractography.tracts.find((t) => t.id === selId);
        if (tr) {
          anchors.push({
            id: tr.id,
            name: formatShortLabel(tr.id),
            position: tr.centroid.clone(),
            category: 'tract',
          });
        }
      }
    }

    return anchors;
  }

  public dispose(): void {
    this.disposed = true;

    for (const h of this.hemis) {
      h.geometry.dispose();
      (h.depthPrepass.material as THREE.Material).dispose();
      (h.frontShaded.material as THREE.Material).dispose();
      (h.backShaded.material as THREE.Material).dispose();
    }
    this.hemis = [];

    for (const s of this.subcortical) {
      s.mesh.geometry.dispose();
      s.material.dispose();
    }
    this.subcortical = [];
    this.subcorticalById.clear();

    if (this.tractography) {
      this.tractography.dispose();
      this.tractography = null;
    }

    if (this.vasculature) {
      this.vasculature.dispose();
      this.vasculature = null;
    }

    if (this.constellation) {
      this.constellation.geometry.dispose();
      this.constellation = null;
    }
    if (this.constellationMat) {
      this.constellationMat.dispose();
      this.constellationMat = null;
    }

    this.placeholderGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
        else m.material.dispose();
      }
    });
  }
}
