import * as THREE from 'three';
import type { BrainAssetManifest } from '../../types/brain';

export type SubcorticalStyle =
  | 'nuclei'
  | 'cerebellum'
  | 'ventricle'
  | 'brainstem'
  | 'callosum';

const STYLE_TO_INT: Record<SubcorticalStyle, number> = {
  nuclei: 0,
  cerebellum: 1,
  ventricle: 2,
  brainstem: 3,
  callosum: 4,
};

export interface SubcorticalUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uBioColor: THREE.IUniform<THREE.Color>;
  uAureliaColor: THREE.IUniform<THREE.Color>;
  uRealColor: THREE.IUniform<THREE.Color>;
  uParColor: THREE.IUniform<THREE.Color>;
  uStyle: THREE.IUniform<number>;
  uRenderMode: THREE.IUniform<number>;
  uClipPlanes: THREE.IUniform<THREE.Vector3>;
  uClipEnabled: THREE.IUniform<THREE.Vector3>;
  uTime: THREE.IUniform<number>;
  uSelected: THREE.IUniform<number>;
  uHovered: THREE.IUniform<number>;
  uActivity: THREE.IUniform<number>;
  uPathwayColor: THREE.IUniform<THREE.Color>;
  uFade: THREE.IUniform<number>;
}

const SUBCORTICAL_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vNormalWorld;
varying vec3 vViewDir;

void main() {
  vLocalPos = position;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const SUBCORTICAL_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uBioColor;
uniform vec3 uAureliaColor;
uniform vec3 uRealColor;
uniform vec3 uParColor;
uniform float uStyle;
uniform float uRenderMode;
uniform vec3 uClipPlanes;
uniform vec3 uClipEnabled;
uniform float uTime;
uniform float uSelected;
uniform float uHovered;
uniform float uActivity;
uniform vec3 uPathwayColor;
uniform float uFade;

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vNormalWorld;
varying vec3 vViewDir;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise3(p);
    p *= 2.13;
    a *= 0.5;
  }
  return v;
}

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

void main() {
  if (uClipEnabled.x > 0.5 && vWorldPos.x > uClipPlanes.x) discard;
  if (uClipEnabled.y > 0.5 && vWorldPos.y > uClipPlanes.y) discard;
  if (uClipEnabled.z > 0.5 && vWorldPos.z > uClipPlanes.z) discard;

  float clipDist = 999.0;
  if (uClipEnabled.x > 0.5) clipDist = min(clipDist, abs(uClipPlanes.x - vWorldPos.x));
  if (uClipEnabled.y > 0.5) clipDist = min(clipDist, abs(uClipPlanes.y - vWorldPos.y));
  if (uClipEnabled.z > 0.5) clipDist = min(clipDist, abs(uClipPlanes.z - vWorldPos.z));
  float cutRim = 1.0 - smoothstep(0.0, 0.14, clipDist);

  bool isBack = !gl_FrontFacing;
  vec3 N = normalize(vNormalWorld) * (isBack ? -1.0 : 1.0);
  vec3 V = normalize(vViewDir);

  int style = int(floor(uStyle + 0.5));
  int mode = int(floor(uRenderMode + 0.5));

  float foliaShade = 1.0;
  float foliaRidge = 0.5;
  float fiberStripe = 0.0;

  // Fine horizontal transverse cerebellar folia ridge shading + normal perturbation
  // Suppressed on interior cut backfaces (!gl_FrontFacing) to prevent moiré striping.
  if (style == 1 && !isBack) {
    float warp = fbm(vLocalPos * 1.45) * 2.5 + sin(vLocalPos.x * 1.6) * 0.45;
    float phase = vLocalPos.y * 42.0 + warp;
    float foliaWave = sin(phase);
    float foliaDeriv = cos(phase);
    float subWave = sin(vLocalPos.y * 84.0 + warp * 1.8) * 0.20;
    foliaRidge = clamp(0.5 + 0.42 * foliaWave + 0.12 * subWave, 0.0, 1.0);
    foliaShade = mix(0.54, 1.10, smoothstep(-0.85, 0.85, foliaWave + subWave));

    vec3 foliaAxis = vec3(0.0, 1.0, 0.18 * sin(vLocalPos.x * 0.8));
    vec3 tangentBump = normalize(foliaAxis - N * dot(N, foliaAxis) + vec3(1e-5));
    N = normalize(N + tangentBump * foliaDeriv * 0.46);
  } else if (style == 1 && isBack) {
    // Clean velvety cut cerebellar parenchyma interior without stripe moiré
    foliaShade = 0.62;
    foliaRidge = 0.35;
  } else if (style == 4) {
    // Subtle transverse commissural fiber grain across corpus callosum
    float warp = fbm(vLocalPos * 2.4) * 1.2;
    fiberStripe = 0.5 + 0.5 * sin(vLocalPos.z * 26.0 + vLocalPos.y * 14.0 + warp);
    N = normalize(N + vec3(0.0, cos(vLocalPos.z * 26.0 + warp) * 0.10, 0.0));
  } else if (style == 3) {
    // Subtle pontine transverse ridges & longitudinal corticospinal tracts
    float ponsZone = smoothstep(-4.8, -3.2, vLocalPos.y) * (1.0 - smoothstep(-2.4, -1.3, vLocalPos.y));
    float ponsStriation = sin(vLocalPos.y * 22.0 + fbm(vLocalPos * 2.0) * 1.4) * ponsZone;
    foliaShade = mix(0.86, 1.08, 0.5 + 0.5 * ponsStriation);
    N = normalize(N + vec3(0.0, ponsStriation * 0.14, 0.0));
  }

  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.5);

  vec3 keyDir = normalize(vec3(0.68, 0.72, 0.55));
  vec3 fillDir = normalize(vec3(-0.75, 0.18, 0.35));
  vec3 rimDir = normalize(vec3(-0.32, 0.48, -0.82));

  float wrapKey = clamp((dot(N, keyDir) + 0.45) / 1.45, 0.0, 1.0);
  float fillDiff = max(dot(N, fillDir), 0.0);
  float rimDiff = max(dot(N, rimDir), 0.0);
  float backSSS = pow(clamp(dot(V, -keyDir + N * 0.35), 0.0, 1.0), 2.4);

  vec3 Hkey = normalize(keyDir + V);
  float specBroad = pow(max(dot(N, Hkey), 0.0), 22.0);
  float specSharp = pow(max(dot(N, Hkey), 0.0), 115.0);

  vec3 baseCol = uBioColor;
  if (mode == 1) baseCol = uRealColor;
  else if (mode == 2) baseCol = uParColor;
  else if (mode == 3) baseCol = mix(uBioColor, toLinear(vec3(0.18, 0.62, 0.92)), 0.45);
  else if (mode == 4) baseCol = uAureliaColor;

  float micro = fbm(vLocalPos * 3.1);
  // Internal translucent gemstone veining driven by warped fbm
  float jewelVein = pow(clamp(fbm(vLocalPos * 2.8 + N * 0.55), 0.0, 1.0), 1.65);
  vec3 color = vec3(0.0);
  vec3 emissive = vec3(0.0);
  float alpha = 1.0;

  if (style == 2) {
    // === VENTRICLES: Luminous Translucent Aquamarine / Citrine CSF with Caustic Shimmer ===
    float causticA = sin(vLocalPos.x * 5.2 + vLocalPos.y * 4.4 + uTime * 1.15 + micro * 3.2);
    float causticB = sin(vLocalPos.z * 6.0 - vLocalPos.y * 3.8 - uTime * 0.9 + micro * 2.7);
    float caustic = pow(clamp(0.5 + 0.5 * causticA * causticB, 0.0, 1.0), 2.5);
    vec3 csfDeep = (mode == 1)
      ? toLinear(vec3(0.18, 0.50, 0.62))
      : (mode == 4 ? toLinear(vec3(0.14, 0.42, 0.48)) : toLinear(vec3(0.08, 0.54, 0.78)));
    vec3 csfLite = (mode == 1)
      ? toLinear(vec3(0.52, 0.85, 0.94))
      : (mode == 4 ? toLinear(vec3(0.68, 0.92, 0.82)) : toLinear(vec3(0.32, 0.96, 1.00)));
    color = mix(csfDeep, csfLite, caustic * 0.55 + fresnel * 0.65);
    color *= (0.38 + wrapKey * 0.62);
    color += csfLite * (specSharp * 0.86 + fresnel * 0.62);
    emissive += csfLite * (caustic * 0.28 + fresnel * 0.34);
    alpha = clamp(0.24 + fresnel * 0.52 + caustic * 0.14, 0.0, 0.86);
    if (mode == 3) alpha *= 0.62;
  } else {
    // === SUBCORTICAL NUCLEI: Backlit Carved Gemstones (modes 0 & 4) / Realistic Tissue ===
    bool isGemMode = (mode == 0 || mode == 4);
    vec3 litBase = baseCol * (isGemMode ? (0.40 + 0.36 * jewelVein) : (0.90 + 0.20 * micro)) * foliaShade;
    if (style == 4) {
      litBase = mix(litBase, litBase * 1.48, fiberStripe * 0.42);
    }

    vec3 keyTint = (mode == 1)
      ? toLinear(vec3(1.0, 0.95, 0.89))
      : (mode == 4 ? toLinear(vec3(1.0, 0.91, 0.72)) : toLinear(vec3(0.90, 0.95, 1.0)));
    vec3 rimTint = (mode == 1)
      ? mix(baseCol, vec3(0.95, 0.82, 0.78), 0.4)
      : (mode == 4 ? mix(baseCol, toLinear(vec3(1.0, 0.86, 0.48)), 0.52) : mix(baseCol, toLinear(vec3(0.36, 0.94, 1.0)), 0.48));

    color = litBase * (0.16 + wrapKey * 0.74 * keyTint + fillDiff * 0.24);
    // Backlit internal gemstone translucency & subsurface scatter
    color += baseCol * (backSSS * (isGemMode ? 0.64 : 0.34) + jewelVein * (isGemMode ? 0.26 : 0.0)) * mix(0.55, 1.0, foliaRidge);
    // Vibrant glowing Fresnel gemstone edge
    float rimStr = (mode == 0) ? 1.12 : (mode == 4 ? 1.18 : (mode == 3 ? 0.92 : 0.26));
    color += rimTint * (fresnel * rimStr + rimDiff * 0.20);
    color += keyTint * (specSharp * (isGemMode ? 0.90 : 0.52) + specBroad * 0.14);

    if (mode == 0 && style == 0) {
      emissive += baseCol * (0.18 * jewelVein + fresnel * 0.38);
      alpha = 0.88;
    } else if (mode == 4 && style == 0) {
      emissive += baseCol * (0.22 * jewelVein + fresnel * 0.42);
      alpha = 0.88;
    } else if ((mode == 0 || mode == 4) && style == 4) {
      emissive += mix(baseCol, rimTint, 0.38) * (0.10 + fiberStripe * 0.12 + fresnel * 0.22);
      alpha = 0.84;
    } else if (mode == 3) {
      emissive += baseCol * (0.14 + fresnel * 0.36);
      alpha = (style == 1 || style == 3) ? 0.48 : 0.40;
    }

    if (isBack) {
      color *= 0.42;
    }
  }

  // Pathway activity pulse
  float pWave = 0.55 + 0.45 * sin(vLocalPos.y * 2.5 + vLocalPos.z * 2.2 - uTime * 4.2);
  emissive += mix(baseCol, uPathwayColor, 0.65) * uActivity * pWave * 0.72;

  // Hover & selection highlight
  if (uHovered > 0.5 && uSelected < 0.5) {
    vec3 hCol = toLinear(vec3(0.58, 0.95, 1.0));
    color += hCol * 0.18;
    emissive += hCol * (0.14 + fresnel * 0.38);
  }
  if (uSelected > 0.5) {
    float sPulse = 0.8 + 0.2 * sin(uTime * 3.8);
    vec3 sCol = toLinear(vec3(0.45, 0.96, 1.0));
    color += sCol * 0.20;
    emissive += sCol * (0.24 * sPulse + fresnel * 0.48);
    if (mode == 3) alpha = max(alpha, 0.78);
  }

  // Cross-section cut glow (refined surgical amber-cyan edge)
  if (cutRim > 0.001) {
    vec3 cutCol = mix(toLinear(vec3(0.92, 0.72, 0.32)), toLinear(vec3(0.22, 0.84, 0.94)), smoothstep(0.0, 0.10, clipDist));
    emissive += cutCol * cutRim * 0.52;
  }

  float finalAlpha = clamp(alpha * uFade, 0.0, 1.0);
  if (finalAlpha < 0.003) discard;

  gl_FragColor = vec4(color + emissive, finalAlpha);
}
`;

export interface SubcorticalPaletteEntry {
  bio: string;
  aurelia: string;
  real: string;
  par: string;
  style: SubcorticalStyle;
}

export const SUBCORTICAL_PALETTE: Record<string, SubcorticalPaletteEntry> = {
  thalamus: { bio: '#f2b866', aurelia: '#ffaa3b', real: '#d9b1a0', par: '#f5b041', style: 'nuclei' },
  hippocampus: { bio: '#2ee2ba', aurelia: '#18d49c', real: '#cfb29c', par: '#2ecc71', style: 'nuclei' },
  amygdala: { bio: '#ff5274', aurelia: '#ff3d5c', real: '#c88c84', par: '#e74c3c', style: 'nuclei' },
  caudate: { bio: '#8b68ff', aurelia: '#d89a4a', real: '#d1b5a8', par: '#9b59b6', style: 'nuclei' },
  putamen: { bio: '#a87aff', aurelia: '#c98438', real: '#c79f96', par: '#8e44ad', style: 'nuclei' },
  pallidum: { bio: '#cb9eff', aurelia: '#e8b86d', real: '#dfcbb8', par: '#a569bd', style: 'nuclei' },
  accumbens: { bio: '#ff70cc', aurelia: '#f27488', real: '#d5a49c', par: '#ec407a', style: 'nuclei' },
  cerebellum: { bio: '#8ba4cc', aurelia: '#dfb573', real: '#c8a596', par: '#7f8fa6', style: 'cerebellum' },
  brainstem: { bio: '#aec2de', aurelia: '#d9caa8', real: '#dfcfc4', par: '#95a5a6', style: 'brainstem' },
  ventricles: { bio: '#38e8ff', aurelia: '#6ce8d0', real: '#7fd6ea', par: '#38bdf8', style: 'ventricle' },
  corpus_callosum: { bio: '#dce6ff', aurelia: '#f2d89b', real: '#ece2d6', par: '#d6e4ff', style: 'callosum' },
  fornix: { bio: '#55f2cc', aurelia: '#6ae8c0', real: '#e6d8ca', par: '#1abc9c', style: 'callosum' },
  hypothalamus: { bio: '#ff9658', aurelia: '#ffb94d', real: '#d89b8e', par: '#f39c12', style: 'nuclei' },
  pituitary: { bio: '#ffc470', aurelia: '#ffd275', real: '#e0a596', par: '#f5b041', style: 'nuclei' },
  pineal: { bio: '#ffe278', aurelia: '#ffeb99', real: '#d4b48c', par: '#f1c40f', style: 'nuclei' },
};

export function getPaletteForSubcortical(id: string): SubcorticalPaletteEntry {
  const clean = id.replace(/^(left_|right_)/, '');
  return SUBCORTICAL_PALETTE[clean] ?? SUBCORTICAL_PALETTE.thalamus;
}

export function createSubcorticalMaterial(
  palette: SubcorticalPaletteEntry,
): THREE.ShaderMaterial {
  const uniforms: SubcorticalUniforms = {
    uBioColor: { value: new THREE.Color(palette.bio) },
    uAureliaColor: { value: new THREE.Color(palette.aurelia) },
    uRealColor: { value: new THREE.Color(palette.real) },
    uParColor: { value: new THREE.Color(palette.par) },
    uStyle: { value: STYLE_TO_INT[palette.style] },
    uRenderMode: { value: 0 },
    uClipPlanes: { value: new THREE.Vector3(999, 999, 999) },
    uClipEnabled: { value: new THREE.Vector3(0, 0, 0) },
    uTime: { value: 0 },
    uSelected: { value: 0 },
    uHovered: { value: 0 },
    uActivity: { value: 0 },
    uPathwayColor: { value: new THREE.Color('#47e6ff') },
    uFade: { value: 0 },
  };

  const isTransparent = palette.style === 'ventricle';
  return new THREE.ShaderMaterial({
    vertexShader: SUBCORTICAL_VERTEX_SHADER,
    fragmentShader: SUBCORTICAL_FRAGMENT_SHADER,
    uniforms,
    transparent: isTransparent,
    depthWrite: !isTransparent,
    side: isTransparent ? THREE.DoubleSide : THREE.DoubleSide,
  });
}

export interface MicroLandmarkResult {
  meshes: { id: string; name: string; mesh: THREE.Mesh; centroid: THREE.Vector3 }[];
}

function getCentroid(
  manifest: BrainAssetManifest,
  id: string,
  fallback: [number, number, number],
): THREE.Vector3 {
  const info = manifest.subcortical.structures[id];
  const c = info ? info.centroid : fallback;
  return new THREE.Vector3(c[0], c[1], c[2]);
}

function mergeGeometriesSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    let norm = g.attributes.normal;
    if (!norm) {
      g.computeVertexNormals();
      norm = g.attributes.normal;
    }
    for (let i = 0; i < pos.count; i++) {
      positions[(vOffset + i) * 3] = pos.getX(i);
      positions[(vOffset + i) * 3 + 1] = pos.getY(i);
      positions[(vOffset + i) * 3 + 2] = pos.getZ(i);
      normals[(vOffset + i) * 3] = norm.getX(i);
      normals[(vOffset + i) * 3 + 1] = norm.getY(i);
      normals[(vOffset + i) * 3 + 2] = norm.getZ(i);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[iOffset + i] = g.index.getX(i) + vOffset;
      }
      iOffset += g.index.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Synthesizes anatomical micro-landmarks anchored directly to real MRI aseg centroids:
 * - Fornix Arch (twin C-shaped tubes from LH/RH Hippocampus beneath CC down to Mammillary Bodies)
 * - Hypothalamus + Infundibular Stalk + Bilobed Pituitary Gland
 * - Pineal Gland
 */
export function buildMicroLandmarks(
  manifest: BrainAssetManifest,
  makeMaterial: (id: string) => THREE.ShaderMaterial,
): MicroLandmarkResult {
  const lhHipp = getCentroid(manifest, 'left_hippocampus', [2.5, -1.6, -1.7]);
  const rhHipp = getCentroid(manifest, 'right_hippocampus', [-2.5, -1.6, -1.7]);
  const lhThal = getCentroid(manifest, 'left_thalamus', [1.1, 0.2, -1.0]);
  const rhThal = getCentroid(manifest, 'right_thalamus', [-1.1, 0.2, -1.0]);
  const cc = getCentroid(manifest, 'corpus_callosum', [0, 1.5, 0.1]);

  const midThal = new THREE.Vector3().addVectors(lhThal, rhThal).multiplyScalar(0.5);

  // 1. Fornix Arch + Mammillary Bodies
  const ccBBox = manifest.subcortical.structures.corpus_callosum?.boundingBox;
  const ccFloorY = ccBBox ? Math.max(midThal.y + 0.95, cc.y - 0.12) : midThal.y + 1.05;
  const fornixGeos: THREE.BufferGeometry[] = [];
  for (const [sign, hipp, thal] of [
    [1, lhHipp, lhThal],
    [-1, rhHipp, rhThal],
  ] as const) {
    const start = new THREE.Vector3(hipp.x * 0.88, hipp.y + 0.35, hipp.z - 0.72);
    const crus = new THREE.Vector3(thal.x * 0.82, thal.y + 0.95, thal.z - 1.15);
    const body = new THREE.Vector3(sign * 0.25, ccFloorY, midThal.z + 0.35);
    const column = new THREE.Vector3(sign * 0.22, midThal.y - 0.18, midThal.z + 1.65);
    const mamm = new THREE.Vector3(sign * 0.22, midThal.y - 1.25, midThal.z + 0.85);
    const curve = new THREE.CatmullRomCurve3([start, crus, body, column, mamm]);
    fornixGeos.push(new THREE.TubeGeometry(curve, 32, 0.115, 8, false));

    const mammBody = new THREE.SphereGeometry(0.18, 14, 12);
    mammBody.translate(mamm.x, mamm.y, mamm.z);
    fornixGeos.push(mammBody);
  }
  const fornixCentroid = new THREE.Vector3(0, ccFloorY, midThal.z + 0.35);
  const fornixMesh = new THREE.Mesh(
    mergeGeometriesSimple(fornixGeos),
    makeMaterial('fornix'),
  );
  fornixMesh.name = 'fornix';
  fornixMesh.userData = { structureId: 'fornix', groupType: 'subcortical' };

  // 2. Hypothalamus (anterior-inferior to thalamus along third ventricle floor)
  const hypoCenter = new THREE.Vector3(0, midThal.y - 1.05, midThal.z + 1.52);
  const hypoBody = new THREE.SphereGeometry(0.46, 18, 14);
  hypoBody.scale(1.18, 0.88, 1.14);
  hypoBody.translate(hypoCenter.x, hypoCenter.y, hypoCenter.z);
  const hypoMesh = new THREE.Mesh(hypoBody, makeMaterial('hypothalamus'));
  hypoMesh.name = 'hypothalamus';
  hypoMesh.userData = { structureId: 'hypothalamus', groupType: 'subcortical' };

  // 3. Infundibular Stalk + Bilobed Pituitary Gland
  const pitGeos: THREE.BufferGeometry[] = [];
  const stalkStart = new THREE.Vector3(0, hypoCenter.y - 0.30, hypoCenter.z + 0.08);
  const stalkEnd = new THREE.Vector3(0, hypoCenter.y - 1.12, hypoCenter.z + 0.22);
  const stalkCurve = new THREE.CatmullRomCurve3([
    stalkStart,
    new THREE.Vector3(0, (stalkStart.y + stalkEnd.y) * 0.5, stalkStart.z + 0.08),
    stalkEnd,
  ]);
  pitGeos.push(new THREE.TubeGeometry(stalkCurve, 10, 0.088, 8, false));

  const pitAnt = new THREE.SphereGeometry(0.25, 16, 12);
  pitAnt.scale(1.40, 0.88, 0.94);
  pitAnt.translate(0, stalkEnd.y - 0.06, stalkEnd.z + 0.14);
  pitGeos.push(pitAnt);

  const pitPost = new THREE.SphereGeometry(0.18, 14, 12);
  pitPost.scale(1.18, 0.84, 0.86);
  pitPost.translate(0, stalkEnd.y - 0.02, stalkEnd.z - 0.11);
  pitGeos.push(pitPost);

  const pitCenter = new THREE.Vector3(0, stalkEnd.y - 0.05, stalkEnd.z);
  const pitMesh = new THREE.Mesh(
    mergeGeometriesSimple(pitGeos),
    makeMaterial('pituitary'),
  );
  pitMesh.name = 'pituitary';
  pitMesh.userData = { structureId: 'pituitary', groupType: 'subcortical' };

  // 4. Pineal Gland (epithalamus midline posterior-superior to thalamus)
  const pinealPos = new THREE.Vector3(0, midThal.y + 0.10, midThal.z - 1.55);
  const pinealGeo = new THREE.SphereGeometry(0.22, 16, 14);
  pinealGeo.scale(0.88, 0.85, 1.32);
  pinealGeo.translate(pinealPos.x, pinealPos.y, pinealPos.z);
  const pinealMesh = new THREE.Mesh(pinealGeo, makeMaterial('pineal'));
  pinealMesh.name = 'pineal';
  pinealMesh.userData = { structureId: 'pineal', groupType: 'subcortical' };

  return {
    meshes: [
      { id: 'fornix', name: 'Fornix', mesh: fornixMesh, centroid: fornixCentroid },
      { id: 'hypothalamus', name: 'Hypothalamus', mesh: hypoMesh, centroid: hypoCenter },
      { id: 'pituitary', name: 'Pituitary Gland', mesh: pitMesh, centroid: pitCenter },
      { id: 'pineal', name: 'Pineal Gland', mesh: pinealMesh, centroid: pinealPos },
    ],
  };
}
