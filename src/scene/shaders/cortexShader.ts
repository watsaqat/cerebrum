import * as THREE from 'three';

export const MAX_CORTICAL_REGIONS = 40;

export interface CortexUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uInflate: THREE.IUniform<number>;
  uExplode: THREE.IUniform<number>;
  uHemisphereSign: THREE.IUniform<number>;
  uClipPlanes: THREE.IUniform<THREE.Vector3>;
  uClipEnabled: THREE.IUniform<THREE.Vector3>;
  uOpacity: THREE.IUniform<number>;
  uRenderMode: THREE.IUniform<number>;
  uOverlayMode: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uSelectedRegion: THREE.IUniform<number>;
  uHoveredRegion: THREE.IUniform<number>;
  uSelectedHemi: THREE.IUniform<number>;
  uHoveredHemi: THREE.IUniform<number>;
  uRegionColors: THREE.IUniform<THREE.Color[]>;
  uRegionActivity: THREE.IUniform<number[]>;
  uRegionMyelin: THREE.IUniform<number[]>;
  uRegionHomunculus: THREE.IUniform<number[]>;
  uRegionMetabolic: THREE.IUniform<number[]>;
  uPathwayColor: THREE.IUniform<THREE.Color>;
  uFade: THREE.IUniform<number>;
}

const CORTEX_VERTEX_SHADER = /* glsl */ `
attribute vec3 aInflatedPos;
attribute vec3 aInflatedNormal;
attribute float aSulc;
attribute float aCurv;
attribute float aRegionId;

uniform float uInflate;
uniform float uExplode;
uniform float uHemisphereSign;

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vSulc;
varying float vCurv;
varying float vRegionId;
varying float vInflatedMix;

void main() {
  float inf = clamp(uInflate, 0.0, 1.0);
  // Smooth ease for organic unfolding feel
  float infEase = inf * inf * (3.0 - 2.0 * inf);

  vec3 pos = mix(position, aInflatedPos, infEase);
  vec3 nrm = normalize(mix(normal, aInflatedNormal, infEase) + vec3(1e-6));

  // Keep anatomical local coordinates (before explode) for overlays & wave patterns
  vLocalPos = pos;

  // Subtle anatomical falx gap (0.14 cm per hemi) eliminates interhemispheric z-fighting
  // at x=0 while preserving seamless bilateral anatomy; explode spreads hemispheres outward.
  pos.x += uHemisphereSign * (0.14 + uExplode * 3.8);

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * nrm);
  vViewDir = normalize(cameraPosition - worldPos.xyz);

  vSulc = aSulc;
  vCurv = aCurv;
  vRegionId = aRegionId;
  vInflatedMix = infEase;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const CORTEX_DEPTH_PREPASS_FRAGMENT = /* glsl */ `
uniform vec3 uClipPlanes;
uniform vec3 uClipEnabled;
varying vec3 vWorldPos;

void main() {
  if (uClipEnabled.x > 0.5 && vWorldPos.x > uClipPlanes.x) discard;
  if (uClipEnabled.y > 0.5 && vWorldPos.y > uClipPlanes.y) discard;
  if (uClipEnabled.z > 0.5 && vWorldPos.z > uClipPlanes.z) discard;
}
`;

const CORTEX_FRAGMENT_SHADER = /* glsl */ `
#define MAX_REGIONS 40

uniform vec3 uClipPlanes;
uniform vec3 uClipEnabled;
uniform float uOpacity;
uniform float uRenderMode;
uniform float uOverlayMode;
uniform float uTime;
uniform float uHemisphereSign;
uniform float uSelectedRegion;
uniform float uHoveredRegion;
uniform float uSelectedHemi;
uniform float uHoveredHemi;
uniform vec3 uRegionColors[MAX_REGIONS];
uniform float uRegionActivity[MAX_REGIONS];
uniform float uRegionMyelin[MAX_REGIONS];
uniform float uRegionHomunculus[MAX_REGIONS];
uniform float uRegionMetabolic[MAX_REGIONS];
uniform vec3 uPathwayColor;
uniform float uFade;

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vSulc;
varying float vCurv;
varying float vRegionId;
varying float vInflatedMix;

// Compact 3D value noise for subtle organic tissue micro-texture & traveling waves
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

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise3(p);
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

// Physical thin-film interference cosine spectrum (icy cyan -> pearl lavender -> champagne rose-gold)
vec3 thinFilm(float phase) {
  vec3 a = vec3(0.55, 0.54, 0.62);
  vec3 b = vec3(0.38, 0.30, 0.34);
  vec3 c = vec3(1.00, 0.94, 0.86);
  vec3 d = vec3(0.02, 0.18, 0.42);
  return toLinear(clamp(a + b * cos(6.2831853 * (c * phase + d)), 0.0, 1.0));
}

// Lookup arrays safely via constant-bound loop (WebGL1/2 universal)
void sampleRegionProps(
  int idx,
  out vec3 rColor,
  out float rActivity,
  out float rMyelin,
  out float rHomunc,
  out float rMetab
) {
  rColor = vec3(0.55, 0.62, 0.78);
  rActivity = 0.0;
  rMyelin = 0.25;
  rHomunc = 0.0;
  rMetab = 0.35;
  for (int i = 0; i < MAX_REGIONS; i++) {
    if (i == idx) {
      rColor = uRegionColors[i];
      rActivity = uRegionActivity[i];
      rMyelin = uRegionMyelin[i];
      rHomunc = uRegionHomunculus[i];
      rMetab = uRegionMetabolic[i];
    }
  }
}

vec3 infernoRamp(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = toLinear(vec3(0.09, 0.04, 0.22));
  vec3 c1 = toLinear(vec3(0.47, 0.09, 0.43));
  vec3 c2 = toLinear(vec3(0.86, 0.28, 0.22));
  vec3 c3 = toLinear(vec3(0.99, 0.68, 0.16));
  vec3 c4 = toLinear(vec3(1.00, 0.96, 0.72));
  if (t < 0.25) return mix(c0, c1, t / 0.25);
  if (t < 0.52) return mix(c1, c2, (t - 0.25) / 0.27);
  if (t < 0.80) return mix(c2, c3, (t - 0.52) / 0.28);
  return mix(c3, c4, (t - 0.80) / 0.20);
}

vec3 homunculusColor(float t) {
  // t: 0 = face/lips/tongue (inferior-lateral), 0.4 = hand/fingers (mid-lateral), 0.72 = arm/trunk, 1.0 = leg/foot (superior-medial)
  t = clamp(t, 0.0, 1.0);
  vec3 face = toLinear(vec3(0.98, 0.34, 0.52));
  vec3 mouth = toLinear(vec3(1.00, 0.62, 0.24));
  vec3 hand = toLinear(vec3(0.24, 0.93, 0.65));
  vec3 arm = toLinear(vec3(0.20, 0.72, 0.98));
  vec3 leg = toLinear(vec3(0.54, 0.40, 1.00));
  if (t < 0.25) return mix(face, mouth, t / 0.25);
  if (t < 0.52) return mix(mouth, hand, (t - 0.25) / 0.27);
  if (t < 0.78) return mix(hand, arm, (t - 0.52) / 0.26);
  return mix(arm, leg, (t - 0.78) / 0.22);
}

void main() {
  // 3-Axis anatomical dissection clipping
  if (uClipEnabled.x > 0.5 && vWorldPos.x > uClipPlanes.x) discard;
  if (uClipEnabled.y > 0.5 && vWorldPos.y > uClipPlanes.y) discard;
  if (uClipEnabled.z > 0.5 && vWorldPos.z > uClipPlanes.z) discard;

  // Cross-section luminous rim within 0.12 cm of any active cut plane
  float clipDist = 999.0;
  if (uClipEnabled.x > 0.5) clipDist = min(clipDist, abs(uClipPlanes.x - vWorldPos.x));
  if (uClipEnabled.y > 0.5) clipDist = min(clipDist, abs(uClipPlanes.y - vWorldPos.y));
  if (uClipEnabled.z > 0.5) clipDist = min(clipDist, abs(uClipPlanes.z - vWorldPos.z));
  float cutRim = 1.0 - smoothstep(0.0, 0.12, clipDist);

  // Clean outward/facing normal handling for interior backface view when clipped
  bool isBack = !gl_FrontFacing;
  vec3 N = normalize(vNormalWorld) * (isBack ? -1.0 : 1.0);
  vec3 V = normalize(vViewDir);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.8);
  float fresnelSoft = pow(1.0 - ndv, 1.65);

  // Region lookup
  int regIdx = int(floor(vRegionId + 0.5));
  float borderFrac = abs(vRegionId - floor(vRegionId + 0.5));
  float regBorder = smoothstep(0.08, 0.42, borderFrac);

  vec3 rColor;
  float rActivity;
  float rMyelin;
  float rHomunc;
  float rMetab;
  sampleRegionProps(regIdx, rColor, rActivity, rMyelin, rHomunc, rMetab);

  // Match hemisphere selector (0 = bilateral)
  float hemiMatchSel = (uSelectedHemi == 0.0 || sign(uSelectedHemi) == sign(uHemisphereSign)) ? 1.0 : 0.0;
  float hemiMatchHov = (uHoveredHemi == 0.0 || sign(uHoveredHemi) == sign(uHemisphereSign)) ? 1.0 : 0.0;
  float isSelected = (uSelectedRegion >= 0.0 && abs(float(regIdx) - uSelectedRegion) < 0.25) ? hemiMatchSel : 0.0;
  float isHovered = (uHoveredRegion >= 0.0 && abs(float(regIdx) - uHoveredRegion) < 0.25) ? hemiMatchHov : 0.0;

  // Sulcal depth & curvature metrics (0 = gyral crown, 1 = deep sulcus)
  float sulc = clamp(vSulc, 0.0, 1.0);
  float curv = clamp(vCurv, 0.0, 1.0);
  float sulcAO = mix(1.0, 0.18, smoothstep(0.14, 0.88, sulc));
  float curvCrease = smoothstep(0.32, 0.90, curv);
  // Subtle micro-texture grain
  float micro = fbm(vLocalPos * 2.8);
  float fine = noise3(vLocalPos * 9.5);
  float fineVessel = smoothstep(0.46, 0.50, abs(fbm(vLocalPos * 5.2) - 0.5));
  float vesselMask = (1.0 - fineVessel) * smoothstep(0.35, 0.85, sulc) * (1.0 - vInflatedMix * 0.65);

  // Balanced studio 3-point lighting
  vec3 keyDir = normalize(vec3(0.68, 0.72, 0.55));
  vec3 fillDir = normalize(vec3(-0.75, 0.18, 0.35));
  vec3 rimDir = normalize(vec3(-0.32, 0.48, -0.82));

  float keyDiff = max(dot(N, keyDir), 0.0);
  float fillDiff = max(dot(N, fillDir), 0.0);
  float rimDiff = max(dot(N, rimDir), 0.0);
  // Wrap diffuse for translucent living tissue feel
  float wrapKey = clamp((dot(N, keyDir) + 0.48) / 1.48, 0.0, 1.0);
  float backSSS = pow(clamp(dot(V, -keyDir + N * 0.32), 0.0, 1.0), 2.6);

  vec3 Hkey = normalize(keyDir + V);
  vec3 Hrim = normalize(rimDir + V);
  float specBroad = pow(max(dot(N, Hkey), 0.0), 24.0);
  float specSharp = pow(max(dot(N, Hkey), 0.0), 140.0);
  float specRim = pow(max(dot(N, Hrim), 0.0), 56.0);

  // Subtle anisotropic micro-etched tangent for Greg Dunn gold-leaf sheen (Mode 4)
  vec3 etchAxis = normalize(vec3(0.18, 1.0, 0.14) + vec3(micro - 0.5) * 0.45);
  vec3 anisoT = normalize(cross(N, etchAxis) + vec3(1e-5));
  float tdh = dot(anisoT, Hkey);
  float anisoSin = sqrt(max(1.0 - tdh * tdh, 0.0));
  float anisoGold = pow(anisoSin, 18.0) * 0.62 + pow(anisoSin, 96.0) * 1.15;

  // Fine synaptic filigree pattern softly breathing along gyral crests
  float filigree = smoothstep(0.56, 0.72, sin(vLocalPos.x * 11.0 + micro * 5.2) * cos(vLocalPos.z * 11.5 - micro * 4.8));

  // Traveling subtle neural wave across cortical surface
  float waveAxis = dot(vLocalPos, normalize(vec3(0.35, 0.65, 0.88))) * 1.45;
  float ambientWave = pow(max(0.0, sin(waveAxis - uTime * 1.55 + micro * 2.1)), 6.0);
  float activeWave = pow(max(0.0, sin(vLocalPos.z * 2.1 + vLocalPos.y * 1.3 - uTime * 4.4 + micro * 3.0)), 3.0);
  float pathwayPulse = rActivity * (0.42 + 0.58 * activeWave);

  vec3 color = vec3(0.0);
  vec3 emissive = vec3(0.0);
  float alpha = uOpacity;

  int mode = int(floor(uRenderMode + 0.5));

  if (mode == 0) {
    // === MODE 0: IRIDESCENT SMOKED CRYSTAL (MOONSTONE & OBSIDIAN) ===
    vec3 crownBase = toLinear(vec3(0.28, 0.31, 0.50));
    vec3 roseSapph = toLinear(vec3(0.56, 0.30, 0.52));
    vec3 sulcDeep  = toLinear(vec3(0.015, 0.014, 0.055));
    vec3 sulcMid   = toLinear(vec3(0.068, 0.060, 0.19));

    // Physical thin-film interference shifting across cyan, lavender & champagne rose-gold
    vec3 film = thinFilm(ndv * 0.78 + curv * 0.28 + micro * 0.22);
    vec3 crownCol = mix(crownBase, mix(roseSapph, film, 0.52), 0.44 + (1.0 - sulc) * 0.18);
    crownCol = mix(crownCol, rColor, 0.12);

    vec3 base = mix(crownCol, sulcMid, smoothstep(0.18, 0.64, sulc));
    base = mix(base, sulcDeep, smoothstep(0.52, 0.90, sulc));
    base *= mix(1.0, 0.46, curvCrease * (1.0 - vInflatedMix * 0.4));

    vec3 keyCol = toLinear(vec3(0.92, 0.95, 1.00));
    vec3 fillCol = toLinear(vec3(0.16, 0.38, 0.80));
    vec3 sssCol = toLinear(vec3(0.84, 0.36, 0.62));

    color = base * (0.10 + wrapKey * 0.70 * keyCol + fillDiff * 0.24 * fillCol) * mix(0.36, 1.0, sulcAO);
    // Warm pearl-rose subsurface translucency
    color += sssCol * (backSSS * 0.30 + wrapKey * 0.09 * (1.0 - sulc)) * (1.0 - 0.72 * sulc);

    // Luminous sapphire-cyan to iris-violet Fresnel edge rim
    vec3 rimCyan = toLinear(vec3(0.16, 0.90, 1.00));
    vec3 rimViolet = toLinear(vec3(0.64, 0.34, 1.00));
    vec3 glassRimCol = mix(rimCyan, rimViolet, clamp(0.5 + 0.5 * N.y - 0.25 * N.x, 0.0, 1.0));
    color += mix(glassRimCol, film, 0.30) * fresnel * 1.05;
    color += glassRimCol * rimDiff * 0.20;

    // Dual-lobe liquid-glass specular
    color += mix(toLinear(vec3(0.88, 0.97, 1.0)), film, 0.22) * (specSharp * 0.96 + specBroad * 0.11 + specRim * 0.30);

    // Delicate animated synaptic filigree shimmering along gyral crests
    float ridgeGlow = (1.0 - smoothstep(0.05, 0.55, sulc)) * (0.45 + 0.55 * fine);
    emissive += mix(rimCyan, toLinear(vec3(1.0, 0.84, 0.68)), micro * 0.55) * ambientWave * ridgeGlow * (0.16 + filigree * 0.18);
    // Active pathway glow
    emissive += mix(uPathwayColor, toLinear(vec3(1.0, 0.90, 0.68)), activeWave * 0.38) * pathwayPulse * 0.82;
    // Faint dark indigo pial trace deep in sulci
    color = mix(color, toLinear(vec3(0.08, 0.04, 0.16)), vesselMask * 0.48);

    // Smoked crystal transparency (0.46..0.90) letting gemstone nuclei & silk tracts glow inside
    float crownSheer = mix(0.52, 0.94, sulc * 0.52 + fresnelSoft * 0.48);
    alpha = clamp(uOpacity * crownSheer + fresnel * (1.0 - uOpacity * 0.55) * 0.46, 0.0, 0.92);
    if (isBack) {
      color *= 0.26;
      alpha *= 0.42;
    }

  } else if (mode == 1) {
    // === MODE 1: ANATOMICAL REALISM (IN VIVO) ===
    vec3 gyrusIvory = toLinear(vec3(0.85, 0.69, 0.62));
    vec3 gyrusWarm  = toLinear(vec3(0.78, 0.56, 0.51));
    vec3 sulcVessel = toLinear(vec3(0.30, 0.07, 0.09));
    vec3 sulcShadow = toLinear(vec3(0.40, 0.17, 0.18));

    vec3 base = mix(gyrusIvory, gyrusWarm, micro * 0.65 + curv * 0.25);
    base = mix(base, sulcShadow, smoothstep(0.26, 0.76, sulc));
    base = mix(base, sulcVessel, smoothstep(0.62, 0.96, sulc) * 0.80);
    // Richer crimson arterial pial micro-capillaries nestled in sulci
    base = mix(base, toLinear(vec3(0.36, 0.04, 0.06)), vesselMask * 0.88);
    base *= mix(1.0, 0.68, curvCrease * 0.58);

    vec3 keyCol = toLinear(vec3(1.00, 0.95, 0.88));
    vec3 fillCol = toLinear(vec3(0.66, 0.75, 0.90));
    vec3 sssCol = toLinear(vec3(0.92, 0.31, 0.24));

    color = base * (0.14 + wrapKey * 0.74 * keyCol + fillDiff * 0.22 * fillCol) * mix(0.62, 1.0, sulcAO);
    float sss = pow(1.0 - max(dot(N, keyDir), 0.0), 1.45) * wrapKey;
    color += sssCol * (sss * 0.18 + backSSS * 0.26) * (1.0 - 0.52 * sulc);
    color += toLinear(vec3(0.95, 0.80, 0.74)) * fresnel * 0.22;
    // Wet arachnoid clear-coat dual-lobe specular sheen
    color += vec3(0.99, 0.97, 0.94) * (specSharp * 0.88 + specBroad * 0.16 + specRim * 0.22);
    emissive += mix(uPathwayColor, toLinear(vec3(1.0, 0.78, 0.45)), 0.35) * pathwayPulse * 0.42;

    if (isBack) {
      color *= 0.46;
      alpha *= 0.62;
    }

  } else if (mode == 2) {
    // === MODE 2: FUNCTIONAL PARCELLATION ATLAS ===
    vec3 parBase = mix(rColor, toLinear(vec3(0.94, 0.96, 1.0)), 0.10);
    vec3 base = parBase * mix(1.06, 0.30, smoothstep(0.18, 0.92, sulc));
    base *= mix(1.0, 0.72, curvCrease * 0.6);
    base *= (0.94 + 0.12 * micro);

    float bGlow = regBorder * (0.28 + 0.72 * max(isSelected, isHovered));
    base = mix(base, toLinear(vec3(0.05, 0.08, 0.15)), regBorder * 0.45 * (1.0 - max(isSelected, isHovered)));

    color = base * (0.22 + wrapKey * 0.66 + fillDiff * 0.20) + rColor * fresnel * 0.26;
    color += vec3(0.92, 0.96, 1.0) * (specSharp * 0.42 + specBroad * 0.09);
    emissive += mix(toLinear(vec3(0.60, 0.95, 1.0)), vec3(1.0), 0.35) * bGlow * 0.55;
    emissive += uPathwayColor * pathwayPulse * 0.52;

    if (isBack) {
      color *= 0.42;
      alpha *= 0.56;
    }

  } else if (mode == 3) {
    // === MODE 3: CONNECTOME GLOW (CRYSTALLINE SAPPHIRE GHOST SHELL) ===
    vec3 ghostDeep = toLinear(vec3(0.03, 0.09, 0.22));
    vec3 ghostRim  = toLinear(vec3(0.20, 0.86, 1.00));
    vec3 ghostAlt  = toLinear(vec3(0.56, 0.38, 1.00));
    vec3 rimCol = mix(ghostRim, ghostAlt, clamp(0.5 + 0.5 * N.y, 0.0, 1.0));

    // Razor-sharp sulcal ridge etching reveals cortical folds as architectural blueprint
    float sulcEtch = smoothstep(0.42, 0.86, sulc) * 0.28;
    float crownEtch = (1.0 - smoothstep(0.04, 0.22, sulc)) * 0.16 * (0.4 + 0.6 * fine);
    color = ghostDeep * (0.28 + wrapKey * 0.25) + rimCol * (fresnel * 1.25 + sulcEtch * 0.42 + crownEtch * 0.35);
    color += rimCol * specSharp * 0.72;
    emissive += rimCol * (fresnel * 0.46 + sulcEtch * 0.12);
    emissive += uPathwayColor * pathwayPulse * 0.55;

    alpha = clamp(0.04 + fresnelSoft * 0.32 + sulcEtch * 0.14 + crownEtch * 0.10 + pathwayPulse * 0.18, 0.0, 0.58);
    if (isBack) {
      alpha *= 0.24;
    }

  } else {
    // === MODE 4: AURELIA (GREG DUNN 'SELF REFLECTED' 24K GOLD LEAF & OBSIDIAN) ===
    vec3 goldBright = toLinear(vec3(1.00, 0.95, 0.76)); // #fff2c2 specular glint
    vec3 gold24k    = toLinear(vec3(0.96, 0.79, 0.43)); // #f6c96e burnished leaf
    vec3 roseCopper = toLinear(vec3(0.85, 0.54, 0.24)); // #d98a3c antique copper
    vec3 obsidian   = toLinear(vec3(0.008, 0.006, 0.004));
    vec3 amberMid   = toLinear(vec3(0.20, 0.11, 0.035));

    // Matte velvet obsidian valleys contrasting sharply with burnished gold ridges
    float ridgeMask = 1.0 - smoothstep(0.10, 0.60, sulc);
    vec3 metalBase = mix(roseCopper, gold24k, 0.45 + 0.38 * micro + 0.25 * (1.0 - curv));
    vec3 base = mix(metalBase, amberMid, smoothstep(0.20, 0.68, sulc));
    base = mix(base, obsidian, smoothstep(0.54, 0.90, sulc));
    base *= mix(1.0, 0.38, curvCrease * (1.0 - vInflatedMix * 0.4));

    vec3 keyCol = toLinear(vec3(1.00, 0.93, 0.78));
    vec3 fillCol = toLinear(vec3(0.20, 0.32, 0.56));
    color = base * (0.09 + wrapKey * 0.62 * keyCol + fillDiff * 0.18 * fillCol) * mix(0.28, 1.0, sulcAO);

    // Anisotropic micro-etched gold-leaf glint dynamically tracking camera orbit
    color += mix(gold24k, goldBright, 0.55) * anisoGold * ridgeMask * 0.68;
    color += goldBright * (specSharp * 0.92 + specRim * 0.24) * (0.25 + 0.75 * ridgeMask);

    // Warm smoked-amber + burnished gold Fresnel rim (subtle sapphire back-edge counterpoint)
    vec3 aureliaRim = mix(gold24k, toLinear(vec3(0.32, 0.66, 0.96)), smoothstep(0.35, -0.55, N.x) * 0.35);
    color += aureliaRim * fresnel * 0.92;
    color += toLinear(vec3(0.88, 0.52, 0.18)) * backSSS * 0.26 * (1.0 - sulc * 0.7);

    // Molten liquid-gold + celestial sapphire traveling firing waves
    vec3 waveGold = toLinear(vec3(1.00, 0.84, 0.36));
    vec3 waveSapph = toLinear(vec3(0.26, 0.72, 1.00));
    vec3 fireCol = mix(waveGold, waveSapph, smoothstep(0.45, 0.85, micro));
    emissive += fireCol * ambientWave * ridgeMask * (0.22 + filigree * 0.28);
    emissive += mix(uPathwayColor, goldBright, activeWave * 0.45) * pathwayPulse * 0.86;

    // Smoked-amber crystal transparency revealing jewel subcortical nuclei & gold fibers
    float amberSheer = mix(0.60, 0.94, sulc * 0.50 + fresnelSoft * 0.50);
    alpha = clamp(uOpacity * amberSheer + fresnel * 0.32, 0.0, 0.94);
    if (isBack) {
      color *= 0.28;
      alpha *= 0.44;
    }
  }

  // === SCIENTIFIC OVERLAYS ===
  int ov = int(floor(uOverlayMode + 0.5));
  if (ov == 1) {
    // Homunculus motor (1.0) & sensory (2.0) strip
    if (rHomunc > 0.5) {
      float hGrad = clamp((vLocalPos.y + 0.5) / 6.2, 0.0, 1.0);
      // Medial foot wrap boosts top near interhemispheric fissure
      float medialBoost = (1.0 - smoothstep(0.6, 2.2, abs(vLocalPos.x))) * smoothstep(2.0, 5.2, vLocalPos.y);
      hGrad = clamp(hGrad + medialBoost * 0.22, 0.0, 1.0);
      vec3 hCol = homunculusColor(hGrad);
      float stripShade = mix(1.0, 0.42, sulc * 0.72);
      float stripShimmer = 0.85 + 0.15 * sin(hGrad * 20.0 - uTime * 3.0);
      vec3 overlayOut = hCol * (0.28 + wrapKey * 0.65) * stripShade + hCol * fresnel * 0.45;
      color = mix(color, overlayOut, 0.90);
      emissive = mix(emissive, hCol * (0.34 * stripShimmer + (rHomunc < 1.5 ? 0.08 : 0.0)), 0.88);
    } else {
      color *= 0.28;
      emissive *= 0.25;
      if (mode != 3) alpha = min(alpha, 0.55);
    }
  } else if (ov == 2) {
    // T1w/T2w Myelin Density (primary V1/A1/S1/M1 pearl-gold vs association indigo)
    vec3 lowM = toLinear(vec3(0.11, 0.15, 0.36));
    vec3 midM = toLinear(vec3(0.32, 0.64, 0.82));
    vec3 hiM  = toLinear(vec3(0.99, 0.88, 0.58));
    float mVal = clamp(rMyelin + (0.5 - sulc) * 0.08, 0.0, 1.0);
    vec3 mCol = (mVal < 0.5) ? mix(lowM, midM, mVal / 0.5) : mix(midM, hiM, (mVal - 0.5) / 0.5);
    mCol *= mix(1.05, 0.48, sulc * 0.75);
    color = mix(color, mCol * (0.32 + wrapKey * 0.64) + mCol * fresnel * 0.32, 0.86);
    emissive = mix(emissive, hiM * smoothstep(0.62, 1.0, mVal) * 0.38, 0.82);
  } else if (ov == 3) {
    // Metabolic FDG-PET thermal ramp
    float pet = clamp(rMetab + rActivity * 0.46 + (ambientWave * 0.06) - sulc * 0.12, 0.0, 1.0);
    vec3 pCol = infernoRamp(pet);
    color = mix(color, pCol * (0.48 + wrapKey * 0.45), 0.88);
    emissive = mix(emissive, pCol * smoothstep(0.45, 1.0, pet) * 0.65, 0.85);
  }

  // === HOVER & SELECTION HIGHLIGHT (sculpted contour + luminous border, never chalky fill) ===
  if (isHovered > 0.5 && isSelected < 0.5) {
    vec3 hRim = toLinear(vec3(0.32, 0.90, 1.0));
    float ridgeKeep = mix(1.0, 0.35, sulc);
    emissive += hRim * (0.04 * ridgeKeep + fresnel * 0.26 + regBorder * 0.45);
  }
  if (isSelected > 0.5) {
    float selPulse = 0.85 + 0.15 * sin(uTime * 3.4);
    vec3 sCol = toLinear(vec3(0.22, 0.92, 1.0));
    vec3 sWarm = toLinear(vec3(1.0, 0.82, 0.38));
    vec3 sTint = mix(sCol, sWarm, 0.18);
    // Preserve sculpted gyral/sulcal shading; concentrate glow on border & grazing rim
    float ridgeMask = mix(1.0, 0.28, smoothstep(0.18, 0.85, sulc));
    color = mix(color, color * 1.06 + sTint * 0.04 * ridgeMask, 0.75);
    emissive += sTint * (0.055 * selPulse * ridgeMask + fresnel * 0.30 + regBorder * 0.68);
    if (mode == 3) alpha = max(alpha, 0.26 + fresnelSoft * 0.42);
  }

  // === REFINED CYAN-GOLD CROSS-SECTION CUT RIM ===
  if (cutRim > 0.001) {
    vec3 cutCyan = toLinear(vec3(0.22, 0.86, 0.96));
    vec3 cutGold = toLinear(vec3(0.95, 0.74, 0.32));
    vec3 cutCol = mix(cutGold, cutCyan, smoothstep(0.0, 0.10, clipDist));
    emissive += cutCol * cutRim * 0.62;
    alpha = max(alpha, cutRim * 0.88);
  }

  vec3 finalColor = color + emissive;
  float finalAlpha = clamp(alpha * uFade, 0.0, 1.0);
  if (finalAlpha < 0.003) discard;

  gl_FragColor = vec4(finalColor, finalAlpha);
}
`;

export function createDefaultCortexUniforms(
  hemiSign: 1 | -1,
): CortexUniforms {
  const regionColors: THREE.Color[] = [];
  const regionActivity: number[] = [];
  const regionMyelin: number[] = [];
  const regionHomunculus: number[] = [];
  const regionMetabolic: number[] = [];

  for (let i = 0; i < MAX_CORTICAL_REGIONS; i++) {
    regionColors.push(new THREE.Color('#6f89b8'));
    regionActivity.push(0);
    regionMyelin.push(0.25);
    regionHomunculus.push(0);
    regionMetabolic.push(0.38);
  }

  return {
    uInflate: { value: 0 },
    uExplode: { value: 0 },
    uHemisphereSign: { value: hemiSign },
    uClipPlanes: { value: new THREE.Vector3(999, 999, 999) },
    uClipEnabled: { value: new THREE.Vector3(0, 0, 0) },
    uOpacity: { value: 0.86 },
    uRenderMode: { value: 0 },
    uOverlayMode: { value: 0 },
    uTime: { value: 0 },
    uSelectedRegion: { value: -1 },
    uHoveredRegion: { value: -1 },
    uSelectedHemi: { value: 0 },
    uHoveredHemi: { value: 0 },
    uRegionColors: { value: regionColors },
    uRegionActivity: { value: regionActivity },
    uRegionMyelin: { value: regionMyelin },
    uRegionHomunculus: { value: regionHomunculus },
    uRegionMetabolic: { value: regionMetabolic },
    uPathwayColor: { value: new THREE.Color('#47e6ff') },
    uFade: { value: 0 },
  };
}

export function createCortexMaterials(uniforms: CortexUniforms): {
  depthPrepass: THREE.ShaderMaterial;
  frontShaded: THREE.ShaderMaterial;
  backShaded: THREE.ShaderMaterial;
} {
  // Two-pass translucent glass depth prepass: writes ONLY front-most cortical depth
  // AFTER subcortical nuclei and DTI tracts render so they shine crystal-clear inside,
  // while preventing rear gyri from double-blending over front gyri.
  const depthPrepass = new THREE.ShaderMaterial({
    vertexShader: CORTEX_VERTEX_SHADER,
    fragmentShader: CORTEX_DEPTH_PREPASS_FRAGMENT,
    uniforms,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    side: THREE.FrontSide,
    // Must be transparent=true so Three.js runs it in the transparent queue
    // strictly at renderOrder 10 (AFTER subcortical=4, ventricles=5, tracts=6, vasc=7)!
    transparent: true,
  });

  const frontShaded = new THREE.ShaderMaterial({
    vertexShader: CORTEX_VERTEX_SHADER,
    fragmentShader: CORTEX_FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -0.5,
    polygonOffsetUnits: -1,
  });

  // Subtle far interior wall when clipping opens the hemisphere
  const backShaded = new THREE.ShaderMaterial({
    vertexShader: CORTEX_VERTEX_SHADER,
    fragmentShader: CORTEX_FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    side: THREE.BackSide,
  });

  return { depthPrepass, frontShaded, backShaded };
}
