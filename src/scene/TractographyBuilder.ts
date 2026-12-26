import * as THREE from 'three';
import type { BrainAssetManifest } from '../types/brain';

export interface TractHandle {
  id: string;
  name: string;
  mesh: THREE.Mesh;
  pickMesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  centroid: THREE.Vector3;
  fiberCount: number;
}

export interface TractographyResult {
  group: THREE.Group;
  tracts: TractHandle[];
  pickables: THREE.Object3D[];
  totalFibers: number;
  setClip: (planes: THREE.Vector3, enabled: THREE.Vector3) => void;
  update: (
    time: number,
    renderMode: number,
    fade: number,
    selectedId: string | null,
    hoveredId: string | null,
    activeTractIds: Set<string>,
    pathwayColor: THREE.Color,
    explode: number,
    inflate: number,
  ) => void;
  dispose: () => void;
}

interface TractSpec {
  id: string;
  name: string;
  bioColor: string;
  realColor: string;
  ribbonWidth: number;
  fiberCount: number;
  pulseSpeed: number;
  hemiMode: 'bilateral' | 'lh' | 'rh' | 'commissural';
}

const TRACT_SPECS: Record<string, TractSpec> = {
  tract_corpus_callosum: {
    id: 'tract_corpus_callosum',
    name: 'Corpus Callosum',
    bioColor: '#ff708d',
    realColor: '#e8d8ca',
    ribbonWidth: 0.044,
    fiberCount: 230,
    pulseSpeed: 0.92,
    hemiMode: 'commissural',
  },
  tract_corticospinal: {
    id: 'tract_corticospinal',
    name: 'Corticospinal Tract',
    bioColor: '#58b4ff',
    realColor: '#d9d4df',
    ribbonWidth: 0.040,
    fiberCount: 120,
    pulseSpeed: 1.15,
    hemiMode: 'bilateral',
  },
  tract_arcuate: {
    id: 'tract_arcuate',
    name: 'Arcuate Fasciculus',
    bioColor: '#48f0c8',
    realColor: '#cce2dc',
    ribbonWidth: 0.042,
    fiberCount: 100,
    pulseSpeed: 1.05,
    hemiMode: 'bilateral',
  },
  tract_slf: {
    id: 'tract_slf',
    name: 'Superior Longitudinal Fasciculus',
    bioColor: '#66f2a2',
    realColor: '#d3e5d7',
    ribbonWidth: 0.036,
    fiberCount: 100,
    pulseSpeed: 0.85,
    hemiMode: 'bilateral',
  },
  tract_uncinate: {
    id: 'tract_uncinate',
    name: 'Uncinate Fasciculus',
    bioColor: '#ffbe61',
    realColor: '#e2d2c0',
    ribbonWidth: 0.036,
    fiberCount: 72,
    pulseSpeed: 0.78,
    hemiMode: 'bilateral',
  },
  tract_cingulum: {
    id: 'tract_cingulum',
    name: 'Cingulum Bundle',
    bioColor: '#b584ff',
    realColor: '#d7cce2',
    ribbonWidth: 0.038,
    fiberCount: 92,
    pulseSpeed: 0.82,
    hemiMode: 'bilateral',
  },
  tract_optic_radiation: {
    id: 'tract_optic_radiation',
    name: 'Optic Radiation',
    bioColor: '#47e8ff',
    realColor: '#cde0e8',
    ribbonWidth: 0.036,
    fiberCount: 104,
    pulseSpeed: 1.25,
    hemiMode: 'bilateral',
  },
  tract_fornix_mfb: {
    id: 'tract_fornix_mfb',
    name: 'Fornix & Medial Forebrain Bundle',
    bioColor: '#ff7be2',
    realColor: '#e0cbd7',
    ribbonWidth: 0.036,
    fiberCount: 84,
    pulseSpeed: 0.96,
    hemiMode: 'bilateral',
  },
};

const TRACT_VERTEX_SHADER = /* glsl */ `
attribute vec3 aTangent;
attribute float aSide;
attribute float aT;
attribute float aSeed;
attribute float aHemiSign;

uniform float uWidth;
uniform float uExplode;
uniform float uRenderMode;
uniform float uSelected;
uniform float uHovered;
uniform float uActivity;

varying vec3 vWorldPos;
varying vec3 vDirRGB;
varying float vSide;
varying float vT;
varying float vSeed;

void main() {
  vec3 pos = position;
  // Slightly expand ipsilateral bundles along with hemisphere explode
  pos.x += aHemiSign * uExplode * 2.4;

  vec3 tanDir = normalize(aTangent + vec3(1e-6));
  // True DTI directional RGB convention:
  // Red = Left-Right (X), Green = Anterior-Posterior (Z), Blue = Superior-Inferior (Y)
  vDirRGB = abs(tanDir);

  vec4 worldCenter = modelMatrix * vec4(pos, 1.0);
  vec3 worldTan = normalize(mat3(modelMatrix) * tanDir);
  vec3 toCam = normalize(cameraPosition - worldCenter.xyz);
  vec3 sideVec = normalize(cross(worldTan, toCam) + vec3(0.0, 1e-4, 0.0));

  float modeBoost = (uRenderMode > 2.5) ? 1.26 : 1.0;
  float selBoost = 1.0 + uSelected * 0.42 + uHovered * 0.22 + uActivity * 0.30;
  // Subtle taper at endpoints so streamlines merge organically into cortex
  float endTaper = smoothstep(0.0, 0.09, aT) * smoothstep(1.0, 0.91, aT);
  float width = uWidth * modeBoost * selBoost * mix(0.45, 1.0, endTaper);

  vec4 worldPos = vec4(worldCenter.xyz + sideVec * aSide * width, 1.0);
  vWorldPos = worldPos.xyz;
  vSide = aSide;
  vT = aT;
  vSeed = aSeed;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const TRACT_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uBioColor;
uniform vec3 uRealColor;
uniform vec3 uPathwayColor;
uniform float uRenderMode;
uniform float uTime;
uniform float uPulseSpeed;
uniform float uSelected;
uniform float uHovered;
uniform float uActivity;
uniform float uFade;
uniform float uInflateFade;
uniform vec3 uClipPlanes;
uniform vec3 uClipEnabled;

varying vec3 vWorldPos;
varying vec3 vDirRGB;
varying float vSide;
varying float vT;
varying float vSeed;

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

void main() {
  if (uClipEnabled.x > 0.5 && vWorldPos.x > uClipPlanes.x) discard;
  if (uClipEnabled.y > 0.5 && vWorldPos.y > uClipPlanes.y) discard;
  if (uClipEnabled.z > 0.5 && vWorldPos.z > uClipPlanes.z) discard;

  // Tapered gossamer silk cross-section with high-energy action-potential beads & decaying comet tails
  float radial = abs(vSide);
  float core = exp(-radial * radial * 10.5);
  float halo = exp(-radial * radial * 3.0);
  float endFade = smoothstep(0.0, 0.10, vT) * smoothstep(1.0, 0.90, vT);

  int mode = int(floor(uRenderMode + 0.5));

  // Vivid saturated DTI directional RGB (Red=L-R, Green=A-P, Blue=S-I)
  vec3 dtiLin = pow(clamp(vDirRGB, vec3(0.02), vec3(1.0)), vec3(2.15));
  float dtiPeak = max(max(dtiLin.r, dtiLin.g), max(dtiLin.b, 0.05));
  dtiLin = (dtiLin / dtiPeak) * 0.92;

  // Mode 4 Aurelia spun-gold / champagne-copper / celestial-sapphire directional palette
  vec3 auLR = toLinear(vec3(0.98, 0.80, 0.42)); // spun 24k gold (commissural L-R)
  vec3 auAP = toLinear(vec3(0.88, 0.54, 0.28)); // champagne copper (association A-P)
  vec3 auSI = toLinear(vec3(0.32, 0.68, 1.00)); // celestial sapphire (projection S-I)
  vec3 auDir = (auLR * vDirRGB.r + auAP * vDirRGB.g + auSI * vDirRGB.b)
             / max(vDirRGB.r + vDirRGB.g + vDirRGB.b, 0.01);

  vec3 baseCol = uBioColor;
  if (mode == 1) {
    baseCol = mix(uRealColor, dtiLin, 0.16);
  } else if (mode == 2) {
    baseCol = mix(uBioColor, dtiLin, 0.40);
  } else if (mode == 3) {
    baseCol = dtiLin;
  } else if (mode == 4) {
    baseCol = auDir;
  } else {
    baseCol = mix(uBioColor, dtiLin, 0.55);
  }

  // Asymmetric high-energy traveling photon bead with decaying comet tail
  float headIdle = fract(uTime * (0.26 * uPulseSpeed) + vSeed * 5.31);
  float distIdle = fract(headIdle - vT);
  float idleBead = exp(-pow(fract(vT - headIdle + 0.5) - 0.5, 2.0) * 1800.0);
  float idleTail = exp(-distIdle * 14.0) * smoothstep(0.0, 0.006, distIdle) * step(distIdle, 0.24);
  float idleSpark = idleBead * 1.15 + idleTail * 0.42;

  // Blazing double-bead packet bursts when tract is active in pathway
  float headActA = fract(uTime * (0.82 * uPulseSpeed) + vSeed * 3.17);
  float headActB = fract(headActA + 0.5);
  float dActA = fract(headActA - vT);
  float dActB = fract(headActB - vT);
  float actPacket = exp(-pow(fract(vT - headActA + 0.5) - 0.5, 2.0) * 900.0)
                  + exp(-dActA * 9.5) * step(dActA, 0.30) * 0.48
                  + exp(-pow(fract(vT - headActB + 0.5) - 0.5, 2.0) * 900.0)
                  + exp(-dActB * 9.5) * step(dActB, 0.30) * 0.48;

  // Refined gossamer fiber gains (zero additive white blowout)
  float modeGain = (mode == 3) ? 0.62 : (mode == 4 ? 0.56 : (mode == 1 ? 0.50 : 0.46));
  vec3 color = baseCol * modeGain * (0.22 + 1.05 * core);

  // Shimmering photon beads
  vec3 beadCol = (mode == 4)
    ? toLinear(vec3(1.00, 0.94, 0.72))
    : mix(baseCol, vec3(0.88, 0.96, 1.0), 0.36);
  color += beadCol * idleSpark * (mode == 3 ? 0.78 : (mode == 4 ? 0.68 : 0.38)) * core;

  // Active pathway glowing action potentials
  vec3 pulseCol = (mode == 4)
    ? toLinear(vec3(1.00, 0.95, 0.74))
    : mix(uPathwayColor, vec3(1.0, 0.94, 0.80), 0.44);
  color += mix(uPathwayColor, baseCol, 0.30) * uActivity * 0.28 * halo;
  color += pulseCol * uActivity * actPacket * (1.10 * core + 0.26 * halo);

  // Hover & selection emphasis
  if (uHovered > 0.5 && uSelected < 0.5) {
    color += (mode == 4 ? toLinear(vec3(1.0, 0.86, 0.48)) : toLinear(vec3(0.35, 0.90, 1.0))) * 0.28 * halo;
  }
  if (uSelected > 0.5) {
    float sPulse = 0.85 + 0.15 * sin(uTime * 3.8);
    vec3 sCol = mode == 4 ? toLinear(vec3(1.0, 0.88, 0.52)) : toLinear(vec3(0.45, 0.95, 1.0));
    color += mix(baseCol, sCol, 0.48) * 0.56 * sPulse * halo;
  }

  float baseAlpha = (mode == 3) ? 0.28 : (mode == 4 ? 0.22 : (mode == 1 ? 0.36 : 0.20));
  baseAlpha += uActivity * 0.22 + uSelected * 0.18 + uHovered * 0.10;
  float alpha = clamp(
    (halo * 0.28 + core * 0.80) * baseAlpha * endFade * uFade * uInflateFade,
    0.0,
    1.0
  );

  if (alpha < 0.005) discard;
  gl_FragColor = vec4(color, alpha);
}
`;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getRegionCentroid(
  manifest: BrainAssetManifest,
  hemi: 'lh' | 'rh',
  regionKey: string,
  fallback: [number, number, number],
): THREE.Vector3 {
  const dict = manifest.regionCentroids[hemi];
  const exact = dict[regionKey];
  if (exact) return new THREE.Vector3(exact[0], exact[1], exact[2]);
  // Try case-insensitive / stripped prefix match
  const lower = regionKey.toLowerCase();
  for (const [k, v] of Object.entries(dict)) {
    const kl = k.toLowerCase().replace(/^(lh_|rh_|left_|right_)/, '');
    if (kl === lower) return new THREE.Vector3(v[0], v[1], v[2]);
  }
  const sign = hemi === 'lh' ? 1 : -1;
  return new THREE.Vector3(fallback[0] * sign, fallback[1], fallback[2]);
}

function getSubCentroid(
  manifest: BrainAssetManifest,
  id: string,
  fallback: [number, number, number],
): THREE.Vector3 {
  const s = manifest.subcortical.structures[id];
  if (s) return new THREE.Vector3(s.centroid[0], s.centroid[1], s.centroid[2]);
  return new THREE.Vector3(fallback[0], fallback[1], fallback[2]);
}

function randJitter(rng: () => number, rx: number, ry: number, rz: number): THREE.Vector3 {
  return new THREE.Vector3(
    (rng() - 0.5) * 2 * rx,
    (rng() - 0.5) * 2 * ry,
    (rng() - 0.5) * 2 * rz,
  );
}

interface RibbonFiberInput {
  points: THREE.Vector3[];
  hemiSign: number;
  seed: number;
}

function buildRibbonGeometry(
  fibers: RibbonFiberInput[],
  segments = 24,
): { geometry: THREE.BufferGeometry; centroid: THREE.Vector3 } {
  const vertsPerFiber = (segments + 1) * 2;
  const indicesPerFiber = segments * 6;
  const totalVerts = fibers.length * vertsPerFiber;
  const totalIndices = fibers.length * indicesPerFiber;

  const positions = new Float32Array(totalVerts * 3);
  const tangents = new Float32Array(totalVerts * 3);
  const sides = new Float32Array(totalVerts);
  const ts = new Float32Array(totalVerts);
  const seeds = new Float32Array(totalVerts);
  const hemiSigns = new Float32Array(totalVerts);
  const indices =
    totalVerts > 65535
      ? new Uint32Array(totalIndices)
      : new Uint16Array(totalIndices);

  const centroid = new THREE.Vector3();
  let sampleCount = 0;

  let vIdx = 0;
  let iIdx = 0;
  const tmpP = new THREE.Vector3();
  const tmpT = new THREE.Vector3();

  for (const fiber of fibers) {
    const curve = new THREE.CatmullRomCurve3(fiber.points, false, 'centripetal', 0.5);
    const baseV = vIdx;

    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      curve.getPoint(t, tmpP);
      curve.getTangent(t, tmpT);
      tmpT.normalize();

      centroid.add(tmpP);
      sampleCount++;

      // Emit two vertices (-1 and +1 side) expanded in vertex shader toward camera
      for (const side of [-1, 1]) {
        positions[vIdx * 3] = tmpP.x;
        positions[vIdx * 3 + 1] = tmpP.y;
        positions[vIdx * 3 + 2] = tmpP.z;
        tangents[vIdx * 3] = tmpT.x;
        tangents[vIdx * 3 + 1] = tmpT.y;
        tangents[vIdx * 3 + 2] = tmpT.z;
        sides[vIdx] = side;
        ts[vIdx] = t;
        seeds[vIdx] = fiber.seed;
        hemiSigns[vIdx] = fiber.hemiSign;
        vIdx++;
      }
    }

    for (let s = 0; s < segments; s++) {
      const a = baseV + s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices[iIdx++] = a;
      indices[iIdx++] = b;
      indices[iIdx++] = c;
      indices[iIdx++] = b;
      indices[iIdx++] = d;
      indices[iIdx++] = c;
    }
  }

  if (sampleCount > 0) centroid.divideScalar(sampleCount);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
  geo.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
  geo.setAttribute('aT', new THREE.BufferAttribute(ts, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aHemiSign', new THREE.BufferAttribute(hemiSigns, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();

  return { geometry: geo, centroid };
}

function mergePickTubes(curves: THREE.CatmullRomCurve3[], radius: number): THREE.BufferGeometry {
  const parts = curves.map((c) => new THREE.TubeGeometry(c, 16, radius, 6, false));
  let vTotal = 0;
  let iTotal = 0;
  for (const g of parts) {
    vTotal += g.attributes.position.count;
    iTotal += g.index ? g.index.count : 0;
  }
  const pos = new Float32Array(vTotal * 3);
  const idx = new Uint32Array(iTotal);
  let vOff = 0;
  let iOff = 0;
  for (const g of parts) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      pos[(vOff + i) * 3] = p.getX(i);
      pos[(vOff + i) * 3 + 1] = p.getY(i);
      pos[(vOff + i) * 3 + 2] = p.getZ(i);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        idx[iOff + i] = g.index.getX(i) + vOff;
      }
      iOff += g.index.count;
    }
    vOff += p.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  merged.computeBoundingSphere();
  return merged;
}

export function buildTractography(manifest: BrainAssetManifest): TractographyResult {
  const group = new THREE.Group();
  group.name = 'dti_tractography';

  const rng = mulberry32(20261226);

  // Pull real anatomical anchor points from manifest
  const cc = getSubCentroid(manifest, 'corpus_callosum', [0, 1.5, 0.2]);
  const bs = getSubCentroid(manifest, 'brainstem', [0, -3.5, -1.6]);

  const lhThal = getSubCentroid(manifest, 'left_thalamus', [1.1, 0.2, -1.0]);
  const rhThal = getSubCentroid(manifest, 'right_thalamus', [-1.1, 0.2, -1.0]);
  const lhPut = getSubCentroid(manifest, 'left_putamen', [2.4, 0.1, 0.4]);
  const rhPut = getSubCentroid(manifest, 'right_putamen', [-2.4, 0.1, 0.4]);
  const lhHipp = getSubCentroid(manifest, 'left_hippocampus', [2.4, -1.6, -1.6]);
  const rhHipp = getSubCentroid(manifest, 'right_hippocampus', [-2.4, -1.6, -1.6]);
  const lhAmyg = getSubCentroid(manifest, 'left_amygdala', [2.2, -1.8, -0.3]);
  const rhAmyg = getSubCentroid(manifest, 'right_amygdala', [-2.2, -1.8, -0.3]);
  const lhAcc = getSubCentroid(manifest, 'left_accumbens', [0.9, -0.8, 1.1]);
  const rhAcc = getSubCentroid(manifest, 'right_accumbens', [-0.9, -0.8, 1.1]);

  const fibersByTract: Record<string, RibbonFiberInput[]> = {};
  const proxyCurvesByTract: Record<string, THREE.CatmullRomCurve3[]> = {};
  for (const key of Object.keys(TRACT_SPECS)) {
    fibersByTract[key] = [];
    proxyCurvesByTract[key] = [];
  }

  // 1. CORPUS CALLOSUM (~230 fibers: genu, body, splenium)
  {
    const lhAnt = getRegionCentroid(manifest, 'lh', 'rostralmiddlefrontal', [3.2, 1.6, 5.2]);
    const rhAnt = getRegionCentroid(manifest, 'rh', 'rostralmiddlefrontal', [-3.2, 1.6, 5.2]);
    const lhSupF = getRegionCentroid(manifest, 'lh', 'superiorfrontal', [1.4, 4.4, 2.8]);
    const rhSupF = getRegionCentroid(manifest, 'rh', 'superiorfrontal', [-1.4, 4.4, 2.8]);
    const lhMid = getRegionCentroid(manifest, 'lh', 'precentral', [3.8, 3.6, -0.2]);
    const rhMid = getRegionCentroid(manifest, 'rh', 'precentral', [-3.8, 3.6, -0.2]);
    const lhPar = getRegionCentroid(manifest, 'lh', 'superiorparietal', [2.6, 4.1, -4.4]);
    const rhPar = getRegionCentroid(manifest, 'rh', 'superiorparietal', [-2.6, 4.1, -4.4]);
    const lhOcc = getRegionCentroid(manifest, 'lh', 'lateraloccipital', [3.2, -0.3, -7.0]);
    const rhOcc = getRegionCentroid(manifest, 'rh', 'lateraloccipital', [-3.2, -0.3, -7.0]);

    const bundles = [
      { l: lhAnt, r: rhAnt, zOff: 2.3, yOff: 0.15, n: 60 },   // Genu (forceps minor)
      { l: lhSupF, r: rhSupF, zOff: 1.2, yOff: 0.65, n: 45 }, // Anterior body
      { l: lhMid, r: rhMid, zOff: -0.1, yOff: 0.72, n: 45 },  // Mid body
      { l: lhPar, r: rhPar, zOff: -1.4, yOff: 0.50, n: 35 },  // Isthmus
      { l: lhOcc, r: rhOcc, zOff: -2.4, yOff: 0.15, n: 45 },  // Splenium (forceps major)
    ];

    for (const b of bundles) {
      const midPt = new THREE.Vector3(0, cc.y + b.yOff, cc.z + b.zOff);
      proxyCurvesByTract.tract_corpus_callosum.push(
        new THREE.CatmullRomCurve3([b.l, midPt, b.r]),
      );
      for (let i = 0; i < b.n; i++) {
        const jL = randJitter(rng, 0.75, 0.85, 0.75);
        const jR = randJitter(rng, 0.75, 0.85, 0.75);
        const jM = randJitter(rng, 0.25, 0.28, 0.42);
        const p0 = b.l.clone().multiplyScalar(0.86).add(jL);
        const p4 = b.r.clone().multiplyScalar(0.86).add(jR);
        const p1 = new THREE.Vector3(p0.x * 0.48, cc.y + b.yOff + 0.15 + jM.y * 0.7, cc.z + b.zOff * 0.92 + jM.z);
        const p2 = midPt.clone().add(jM);
        const p3 = new THREE.Vector3(p4.x * 0.48, cc.y + b.yOff + 0.15 + jM.y * 0.7, cc.z + b.zOff * 0.92 + jM.z);
        fibersByTract.tract_corpus_callosum.push({
          points: [p0, p1, p2, p3, p4],
          hemiSign: 0,
          seed: rng(),
        });
      }
    }
  }

  // Bilateral tracts helper
  for (const hemi of ['lh', 'rh'] as const) {
    const sign = hemi === 'lh' ? 1 : -1;
    const thal = hemi === 'lh' ? lhThal : rhThal;
    const put = hemi === 'lh' ? lhPut : rhPut;
    const hipp = hemi === 'lh' ? lhHipp : rhHipp;
    const amyg = hemi === 'lh' ? lhAmyg : rhAmyg;
    const acc = hemi === 'lh' ? lhAcc : rhAcc;

    // 2. CORTICOSPINAL TRACT (M1 fan -> internal capsule -> brainstem)
    {
      const m1 = getRegionCentroid(manifest, hemi, 'precentral', [3.6 * sign, 3.8, -0.3]);
      const para = getRegionCentroid(manifest, hemi, 'paracentral', [0.8 * sign, 4.9, -1.6]);
      const icPt = new THREE.Vector3(
        (thal.x * 0.55 + put.x * 0.45),
        thal.y + 0.25,
        thal.z + 0.42,
      );
      const pedPt = new THREE.Vector3(sign * 0.65, bs.y + 1.55, bs.z + 0.55);
      const medPt = new THREE.Vector3(sign * 0.32, bs.y - 1.25, bs.z + 0.12);
      proxyCurvesByTract.tract_corticospinal.push(
        new THREE.CatmullRomCurve3([m1, icPt, pedPt, medPt]),
      );

      for (let i = 0; i < 60; i++) {
        const usePara = i < 16;
        const top = (usePara ? para : m1).clone().multiplyScalar(0.90).add(randJitter(rng, 0.72, 0.60, 0.55));
        const cr = new THREE.Vector3(
          top.x * 0.58 + icPt.x * 0.42 + (rng() - 0.5) * 0.35,
          (top.y + icPt.y) * 0.52,
          (top.z + icPt.z) * 0.5 + (rng() - 0.5) * 0.35,
        );
        const ic = icPt.clone().add(randJitter(rng, 0.20, 0.22, 0.24));
        const ped = pedPt.clone().add(randJitter(rng, 0.16, 0.18, 0.18));
        const bot = medPt.clone().add(randJitter(rng, 0.14, 0.22, 0.16));
        fibersByTract.tract_corticospinal.push({
          points: [top, cr, ic, ped, bot],
          hemiSign: sign,
          seed: rng(),
        });
      }
    }

    // 3. ARCUATE FASCICULUS (Broca <-> Wernicke arching over Sylvian fissure; dominant LH thicker!)
    {
      const broca = getRegionCentroid(manifest, hemi, 'parsopercularis', [4.5 * sign, 1.3, 2.3]);
      const wernicke = getRegionCentroid(manifest, hemi, 'superiortemporal', [4.9 * sign, -0.8, -1.9]);
      const smg = getRegionCentroid(manifest, hemi, 'supramarginal', [4.7 * sign, 1.9, -2.5]);
      const count = hemi === 'lh' ? 62 : 38;
      const arcApex = new THREE.Vector3(
        smg.x * 0.78,
        Math.max(broca.y, smg.y) + 0.35,
        (broca.z + wernicke.z) * 0.5 - 0.55,
      );
      proxyCurvesByTract.tract_arcuate.push(
        new THREE.CatmullRomCurve3([broca, arcApex, wernicke]),
      );

      for (let i = 0; i < count; i++) {
        const j = randJitter(rng, 0.28, 0.32, 0.36);
        const p0 = broca.clone().multiplyScalar(0.84).add(randJitter(rng, 0.32, 0.42, 0.42));
        const p1 = new THREE.Vector3(p0.x * 0.88 + j.x * 0.4, arcApex.y * 0.88 + j.y, broca.z * 0.38 + j.z);
        const p2 = arcApex.clone().multiplyScalar(0.92).add(randJitter(rng, 0.28, 0.30, 0.35));
        const p3 = new THREE.Vector3(smg.x * 0.82 + j.x * 0.4, (smg.y + wernicke.y) * 0.52 + j.y, wernicke.z - 0.85 + j.z);
        const p4 = wernicke.clone().multiplyScalar(0.85).add(randJitter(rng, 0.30, 0.36, 0.48));
        fibersByTract.tract_arcuate.push({
          points: [p0, p1, p2, p3, p4],
          hemiSign: sign,
          seed: rng(),
        });
      }
    }

    // 4. SUPERIOR LONGITUDINAL FASCICULUS (SLF: Frontal <-> Parietal/Temporal)
    {
      const front = getRegionCentroid(manifest, hemi, 'rostralmiddlefrontal', [3.2 * sign, 0.2, 6.4]);
      const caud = getRegionCentroid(manifest, hemi, 'caudalmiddlefrontal', [4.0 * sign, 2.6, 3.0]);
      const ipar = getRegionCentroid(manifest, hemi, 'inferiorparietal', [4.4 * sign, 1.3, -4.4]);
      const midSlf = caud.clone().lerp(ipar, 0.52).multiplyScalar(0.82);
      proxyCurvesByTract.tract_slf.push(
        new THREE.CatmullRomCurve3([front, caud, ipar]),
      );

      for (let i = 0; i < 50; i++) {
        const j = randJitter(rng, 0.32, 0.32, 0.36);
        const p0 = front.clone().multiplyScalar(0.80).add(j);
        const p1 = caud.clone().multiplyScalar(0.80).add(randJitter(rng, 0.30, 0.32, 0.36));
        const p2 = midSlf.clone().add(new THREE.Vector3(j.x * 0.45, 0.35 + j.y * 0.55, j.z * 0.45));
        const p3 = ipar.clone().multiplyScalar(0.82).add(randJitter(rng, 0.32, 0.38, 0.42));
        fibersByTract.tract_slf.push({
          points: [p0, p1, p2, p3],
          hemiSign: sign,
          seed: rng(),
        });
      }
    }

    // 5. UNCINATE FASCICULUS (Orbitofrontal <-> Anterior Temporal Pole / Amygdala)
    {
      const ofc = getRegionCentroid(manifest, hemi, 'lateralorbitofrontal', [2.5 * sign, -3.4, 5.0]);
      const tpole = getRegionCentroid(manifest, hemi, 'temporalpole', [2.9 * sign, -4.9, 3.4]);
      const hook = ofc.clone().lerp(tpole, 0.48).add(new THREE.Vector3(sign * -0.25, 0.65, -1.15));
      proxyCurvesByTract.tract_uncinate.push(
        new THREE.CatmullRomCurve3([ofc, hook, tpole]),
      );

      for (let i = 0; i < 36; i++) {
        const j = randJitter(rng, 0.24, 0.22, 0.26);
        const p0 = ofc.clone().multiplyScalar(0.86).add(randJitter(rng, 0.28, 0.20, 0.30));
        const p1 = hook.clone().add(j);
        const p2 = amyg.clone().lerp(tpole, 0.52).add(randJitter(rng, 0.24, 0.22, 0.28));
        const p3 = tpole.clone().multiplyScalar(0.88).add(randJitter(rng, 0.24, 0.24, 0.28));
        fibersByTract.tract_uncinate.push({
          points: [p0, p1, p2, p3],
          hemiSign: sign,
          seed: rng(),
        });
      }
    }

    // 6. CINGULUM BUNDLE (Rostral ACC -> Posterior Cingulate -> Isthmus -> Parahippocampal)
    {
      const racc = getRegionCentroid(manifest, hemi, 'rostralanteriorcingulate', [0.3 * sign, -1.8, 5.8]);
      const cacc = getRegionCentroid(manifest, hemi, 'caudalanteriorcingulate', [0.25 * sign, 0.95, 4.1]);
      const pcc = getRegionCentroid(manifest, hemi, 'posteriorcingulate', [0.15 * sign, 1.95, 0.38]);
      const isth = getRegionCentroid(manifest, hemi, 'isthmuscingulate', [0.44 * sign, -0.05, -2.5]);
      const parah = getRegionCentroid(manifest, hemi, 'parahippocampal', [2.5 * sign, -3.8, -1.4]);
      const spl = isth.clone().add(new THREE.Vector3(sign * 0.35, -0.25, -0.35));
      proxyCurvesByTract.tract_cingulum.push(
        new THREE.CatmullRomCurve3([racc, cacc, pcc, spl, parah]),
      );

      for (let i = 0; i < 46; i++) {
        const j = randJitter(rng, 0.16, 0.20, 0.24);
        const p0 = racc.clone().add(new THREE.Vector3(sign * 0.24, 0.1, -0.3)).add(j);
        const p1 = cacc.clone().add(new THREE.Vector3(sign * 0.35, 0.22, -0.2)).add(j);
        const p2 = pcc.clone().add(new THREE.Vector3(sign * 0.35, -0.15, -0.1)).add(j);
        const p3 = spl.clone().add(randJitter(rng, 0.20, 0.22, 0.26));
        const p4 = parah.clone().lerp(hipp, 0.42).add(randJitter(rng, 0.22, 0.22, 0.26));
        fibersByTract.tract_cingulum.push({
          points: [p0, p1, p2, p3, p4],
          hemiSign: sign,
          seed: rng(),
        });
      }
    }

    // 7. OPTIC RADIATION (LGN/Lateral Thalamus -> Meyer's Loop -> V1 Pericalcarine)
    {
      const v1 = getRegionCentroid(manifest, hemi, 'pericalcarine', [1.4 * sign, -0.5, -6.9]);
      const lgn = new THREE.Vector3(thal.x + sign * 0.85, thal.y - 0.55, thal.z - 0.65);
      const meyer = new THREE.Vector3(thal.x + sign * 2.25, thal.y - 1.1, thal.z - 1.8);
      proxyCurvesByTract.tract_optic_radiation.push(
        new THREE.CatmullRomCurve3([lgn, meyer, v1]),
      );

      for (let i = 0; i < 52; i++) {
        const loopT = rng(); // 0 = direct superior, 1 = sweeping Meyer's loop
        const p0 = lgn.clone().add(randJitter(rng, 0.18, 0.18, 0.22));
        const p1 = new THREE.Vector3(
          lgn.x + sign * (1.25 + loopT * 1.15) + (rng() - 0.5) * 0.28,
          lgn.y + (0.35 - loopT * 0.95) + (rng() - 0.5) * 0.28,
          lgn.z - (0.65 + (1 - loopT) * 0.65) + (rng() - 0.5) * 0.35,
        );
        const p2 = new THREE.Vector3(
          sign * (2.65 + loopT * 0.55) + (rng() - 0.5) * 0.30,
          v1.y + (0.55 - loopT * 0.85) + (rng() - 0.5) * 0.32,
          (lgn.z + v1.z) * 0.52 + (rng() - 0.5) * 0.42,
        );
        const p3 = v1.clone().multiplyScalar(0.92).add(randJitter(rng, 0.40, 0.52, 0.36));
        fibersByTract.tract_optic_radiation.push({
          points: [p0, p1, p2, p3],
          hemiSign: sign,
          seed: rng(),
        });
      }
    }

    // 8. FORNIX & MEDIAL FOREBRAIN BUNDLE (Hippocampus -> Mammillary + VTA/BS -> Accumbens -> OFC/ACC)
    {
      const vta = new THREE.Vector3(sign * 0.38, bs.y + 1.85, bs.z + 0.35);
      const mofc = getRegionCentroid(manifest, hemi, 'medialorbitofrontal', [0.8 * sign, -1.2, 4.1]);
      proxyCurvesByTract.tract_fornix_mfb.push(
        new THREE.CatmullRomCurve3([vta, acc, mofc]),
      );

      // Fornix fibers
      for (let i = 0; i < 20; i++) {
        const j = randJitter(rng, 0.14, 0.14, 0.18);
        const p0 = hipp.clone().add(new THREE.Vector3(0, 0.1, -0.45)).add(j);
        const p1 = new THREE.Vector3(thal.x * 0.88, thal.y + 0.85, thal.z - 1.05).add(j);
        const p2 = new THREE.Vector3(sign * 0.28, cc.y - 0.38, thal.z + 0.22).add(j);
        const p3 = new THREE.Vector3(sign * 0.24, thal.y - 0.95, thal.z + 0.78).add(j);
        fibersByTract.tract_fornix_mfb.push({
          points: [p0, p1, p2, p3],
          hemiSign: sign * 0.35,
          seed: rng(),
        });
      }

      // Medial forebrain bundle (mesolimbic/mesocortical dopamine circuit)
      for (let i = 0; i < 22; i++) {
        const j = randJitter(rng, 0.18, 0.20, 0.22);
        const p0 = vta.clone().add(randJitter(rng, 0.14, 0.16, 0.18));
        const p1 = new THREE.Vector3(sign * 0.82, thal.y - 0.82, thal.z + 0.95).add(j);
        const p2 = acc.clone().add(j);
        const p3 = mofc.clone().multiplyScalar(0.86).add(randJitter(rng, 0.32, 0.36, 0.42));
        fibersByTract.tract_fornix_mfb.push({
          points: [p0, p1, p2, p3],
          hemiSign: sign * 0.45,
          seed: rng(),
        });
      }
    }
  }

  const tracts: TractHandle[] = [];
  const pickables: THREE.Object3D[] = [];
  let totalFibers = 0;

  for (const spec of Object.values(TRACT_SPECS)) {
    const fibers = fibersByTract[spec.id];
    totalFibers += fibers.length;
    const { geometry, centroid } = buildRibbonGeometry(fibers, 24);

    const material = new THREE.ShaderMaterial({
      vertexShader: TRACT_VERTEX_SHADER,
      fragmentShader: TRACT_FRAGMENT_SHADER,
      uniforms: {
        uWidth: { value: spec.ribbonWidth },
        uExplode: { value: 0 },
        uRenderMode: { value: 0 },
        uBioColor: { value: new THREE.Color(spec.bioColor) },
        uRealColor: { value: new THREE.Color(spec.realColor) },
        uPathwayColor: { value: new THREE.Color('#47e6ff') },
        uTime: { value: 0 },
        uPulseSpeed: { value: spec.pulseSpeed },
        uSelected: { value: 0 },
        uHovered: { value: 0 },
        uActivity: { value: 0 },
        uFade: { value: 0 },
        uInflateFade: { value: 1 },
        uClipPlanes: { value: new THREE.Vector3(999, 999, 999) },
        uClipEnabled: { value: new THREE.Vector3(0, 0, 0) },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = spec.id;
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;

    const pickGeo = mergePickTubes(proxyCurvesByTract[spec.id], 0.34);
    const pickMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      colorWrite: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pickMesh = new THREE.Mesh(pickGeo, pickMat);
    pickMesh.name = `${spec.id}_pick`;
    pickMesh.userData = { structureId: spec.id, groupType: 'tract' };

    group.add(mesh);
    group.add(pickMesh);
    pickables.push(pickMesh);

    tracts.push({
      id: spec.id,
      name: spec.name,
      mesh,
      pickMesh,
      material,
      centroid,
      fiberCount: fibers.length,
    });
  }

  return {
    group,
    tracts,
    pickables,
    totalFibers,
    setClip(planes: THREE.Vector3, enabled: THREE.Vector3) {
      for (const t of tracts) {
        t.material.uniforms.uClipPlanes.value.copy(planes);
        t.material.uniforms.uClipEnabled.value.copy(enabled);
      }
    },
    update(
      time,
      renderMode,
      fade,
      selectedId,
      hoveredId,
      activeTractIds,
      pathwayColor,
      explode,
      inflate,
    ) {
      // Fade tracts cleanly if user dramatically inflates cortex so they stay tasteful
      const inflateFade = Math.max(0.15, 1.0 - Math.max(0, inflate - 0.35) * 1.1);
      // In realistic mode use normal blending for crisp creamy white-matter look, additive in bioluminescent/connectome
      const useAdditive = renderMode !== 1;
      for (const t of tracts) {
        const u = t.material.uniforms;
        u.uTime.value = time;
        u.uRenderMode.value = renderMode;
        u.uFade.value = fade;
        u.uInflateFade.value = inflateFade;
        u.uExplode.value = explode;
        u.uSelected.value = selectedId === t.id ? 1 : 0;
        u.uHovered.value = hoveredId === t.id ? 1 : 0;
        const targetAct = activeTractIds.has(t.id) ? 1.0 : 0.0;
        u.uActivity.value = THREE.MathUtils.lerp(u.uActivity.value as number, targetAct, 0.12);
        u.uPathwayColor.value.copy(pathwayColor);

        const desiredBlend = useAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
        if (t.material.blending !== desiredBlend) {
          t.material.blending = desiredBlend;
          t.material.needsUpdate = true;
        }
      }
    },
    dispose() {
      for (const t of tracts) {
        t.mesh.geometry.dispose();
        t.material.dispose();
        t.pickMesh.geometry.dispose();
        (t.pickMesh.material as THREE.Material).dispose();
      }
    },
  };
}
