import * as THREE from 'three';
import type { BrainAssetManifest } from '../types/brain';

export interface VasculatureResult {
  group: THREE.Group;
  setClip: (planes: THREE.Vector3, enabled: THREE.Vector3) => void;
  update: (
    time: number,
    renderMode: number,
    fade: number,
    explode: number,
    inflate: number,
  ) => void;
  dispose: () => void;
}

const VASC_VERTEX_SHADER = /* glsl */ `
attribute float aHemiSign;
attribute float aPulsePhase;

uniform float uExplode;
uniform float uTime;

varying vec3 vWorldPos;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vPulse;

// Physiological 72 BPM (1.2 Hz) arterial waveform with systolic peak + dicrotic notch
float arterialPulse(float t) {
  float c = fract(t * 1.2);
  float systolic = exp(-pow((c - 0.14) / 0.068, 2.0));
  float dicrotic = 0.34 * exp(-pow((c - 0.34) / 0.085, 2.0));
  return systolic + dicrotic;
}

void main() {
  float pulse = arterialPulse(uTime - aPulsePhase * 0.14);
  vPulse = pulse;

  // Tiny authentic radial systolic wall expansion
  vec3 pos = position + normal * (pulse * 0.008);
  pos.x += aHemiSign * uExplode * 3.8;

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const VASC_FRAGMENT_SHADER = /* glsl */ `
uniform float uRenderMode;
uniform float uFade;
uniform float uInflateFade;
uniform vec3 uClipPlanes;
uniform vec3 uClipEnabled;

varying vec3 vWorldPos;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vPulse;

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

void main() {
  if (uClipEnabled.x > 0.5 && vWorldPos.x > uClipPlanes.x) discard;
  if (uClipEnabled.y > 0.5 && vWorldPos.y > uClipPlanes.y) discard;
  if (uClipEnabled.z > 0.5 && vWorldPos.z > uClipPlanes.z) discard;

  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(vViewDir);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.4);

  vec3 keyDir = normalize(vec3(0.68, 0.72, 0.55));
  float diff = clamp((dot(N, keyDir) + 0.35) / 1.35, 0.0, 1.0);
  vec3 H = normalize(keyDir + V);
  float spec = pow(max(dot(N, H), 0.0), 64.0);

  int mode = int(floor(uRenderMode + 0.5));
  vec3 arteryDark = toLinear(vec3(0.42, 0.05, 0.08));
  vec3 arteryBright = toLinear(vec3(0.92, 0.16, 0.20));
  vec3 bioTint = toLinear(vec3(0.96, 0.22, 0.42));
  vec3 rimTint = bioTint;

  vec3 baseCol = mix(arteryDark, arteryBright, 0.45 + vPulse * 0.45);
  float alpha = 0.90;

  if (mode == 0) {
    // Luminous ruby-rose blown-glass vessels
    baseCol = mix(toLinear(vec3(0.48, 0.06, 0.20)), bioTint, 0.52 + vPulse * 0.32);
    rimTint = toLinear(vec3(1.00, 0.46, 0.64));
    alpha = 0.64;
  } else if (mode == 2) {
    alpha = 0.52;
  } else if (mode == 3) {
    baseCol = mix(toLinear(vec3(0.68, 0.16, 0.30)), toLinear(vec3(0.96, 0.30, 0.46)), vPulse);
    alpha = 0.28;
  } else if (mode == 4) {
    // Aurelia: delicate antique bronze-crimson / molten-copper arteries
    baseCol = mix(toLinear(vec3(0.38, 0.09, 0.06)), toLinear(vec3(0.86, 0.36, 0.18)), 0.42 + vPulse * 0.48);
    rimTint = toLinear(vec3(1.00, 0.72, 0.36));
    alpha = 0.72;
  }

  vec3 color = baseCol * (0.24 + diff * 0.76);
  color += rimTint * (fresnel * 0.56 + vPulse * 0.32);
  color += vec3(1.0, 0.92, 0.90) * spec * 0.72;

  float finalAlpha = clamp(alpha * uFade * uInflateFade, 0.0, 1.0);
  if (finalAlpha < 0.01) discard;
  gl_FragColor = vec4(color, finalAlpha);
}
`;

interface SampledPoint {
  p: THREE.Vector3;
  n: THREE.Vector3;
}

function sampleSurfacePoints(
  positions: Float32Array,
  normalsInt8: Int8Array,
  maxSamples = 2600,
): SampledPoint[] {
  const vertexCount = Math.floor(positions.length / 3);
  const stride = Math.max(1, Math.floor(vertexCount / maxSamples));
  const out: SampledPoint[] = [];
  for (let i = 0; i < vertexCount; i += stride) {
    const nx = normalsInt8[i * 3] / 127;
    const ny = normalsInt8[i * 3 + 1] / 127;
    const nz = normalsInt8[i * 3 + 2] / 127;
    out.push({
      p: new THREE.Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]),
      n: new THREE.Vector3(nx, ny, nz).normalize(),
    });
  }
  return out;
}

function snapToSurface(
  target: THREE.Vector3,
  samples: SampledPoint[],
  outwardOffset: number,
): THREE.Vector3 {
  let bestDistSq = Infinity;
  let best = samples[0];
  for (let i = 0; i < samples.length; i++) {
    const dSq = target.distanceToSquared(samples[i].p);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = samples[i];
    }
  }
  if (!best) return target.clone();
  return best.p.clone().addScaledVector(best.n, outwardOffset);
}

interface TubeBuildItem {
  curve: THREE.CatmullRomCurve3;
  radius: number;
  hemiSign: number;
  pulsePhase: number;
  segments: number;
}

function mergeArterialTubes(items: TubeBuildItem[]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  let vTotal = 0;
  let iTotal = 0;

  for (const item of items) {
    const g = new THREE.TubeGeometry(item.curve, item.segments, item.radius, 7, false);
    const vCount = g.attributes.position.count;
    const hemiArr = new Float32Array(vCount).fill(item.hemiSign);
    const phaseArr = new Float32Array(vCount);
    const uvs = g.attributes.uv;
    for (let i = 0; i < vCount; i++) {
      // UV.x runs 0..1 along tube length -> progressive arterial pulse propagation
      phaseArr[i] = item.pulsePhase + uvs.getX(i) * 0.85;
    }
    g.setAttribute('aHemiSign', new THREE.BufferAttribute(hemiArr, 1));
    g.setAttribute('aPulsePhase', new THREE.BufferAttribute(phaseArr, 1));
    geos.push(g);
    vTotal += vCount;
    iTotal += g.index ? g.index.count : 0;
  }

  const pos = new Float32Array(vTotal * 3);
  const norm = new Float32Array(vTotal * 3);
  const hemi = new Float32Array(vTotal);
  const phase = new Float32Array(vTotal);
  const indices = vTotal > 65535 ? new Uint32Array(iTotal) : new Uint16Array(iTotal);

  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const h = g.attributes.aHemiSign;
    const ph = g.attributes.aPulsePhase;
    for (let i = 0; i < p.count; i++) {
      pos[(vOff + i) * 3] = p.getX(i);
      pos[(vOff + i) * 3 + 1] = p.getY(i);
      pos[(vOff + i) * 3 + 2] = p.getZ(i);
      norm[(vOff + i) * 3] = n.getX(i);
      norm[(vOff + i) * 3 + 1] = n.getY(i);
      norm[(vOff + i) * 3 + 2] = n.getZ(i);
      hemi[vOff + i] = h.getX(i);
      phase[vOff + i] = ph.getX(i);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[iOff + i] = g.index.getX(i) + vOff;
      }
      iOff += g.index.count;
    }
    vOff += p.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('aHemiSign', new THREE.BufferAttribute(hemi, 1));
  merged.setAttribute('aPulsePhase', new THREE.BufferAttribute(phase, 1));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds the Circle of Willis (ICA, Basilar, ACA/MCA/PCA, ACom/PCom) anchored
 * to real MRI subcortical centroids + organic branching pial arterial trees
 * hugging the real cortical pial surface.
 */
export function buildVasculature(
  manifest: BrainAssetManifest,
  lhPialPositions: Float32Array,
  lhPialNormals: Int8Array,
  rhPialPositions: Float32Array,
  rhPialNormals: Int8Array,
): VasculatureResult {
  const group = new THREE.Group();
  group.name = 'cerebral_vasculature';

  const bs = manifest.subcortical.structures.brainstem?.centroid ?? [0, -3.5, -1.6];
  const lhThal = manifest.subcortical.structures.left_thalamus?.centroid ?? [1.1, 0.2, -1.0];
  const rhThal = manifest.subcortical.structures.right_thalamus?.centroid ?? [-1.1, 0.2, -1.0];
  const midY = (lhThal[1] + rhThal[1]) * 0.5;
  const midZ = (lhThal[2] + rhThal[2]) * 0.5;

  // Circle of Willis center sits just anterior-inferior to thalamus / ventral midbrain
  const cowY = midY - 1.55;
  const cowZ = midZ + 1.45;

  const items: TubeBuildItem[] = [];

  // Vertebral arteries merging into Basilar trunk running anterior to pons/brainstem
  const vertL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.45, bs[1] - 2.35, bs[2] + 0.52),
    new THREE.Vector3(0.28, bs[1] - 1.25, bs[2] + 0.92),
    new THREE.Vector3(0.0, bs[1] - 0.35, bs[2] + 1.22),
  ]);
  const vertR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.45, bs[1] - 2.35, bs[2] + 0.52),
    new THREE.Vector3(-0.28, bs[1] - 1.25, bs[2] + 0.92),
    new THREE.Vector3(0.0, bs[1] - 0.35, bs[2] + 1.22),
  ]);
  const basilar = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, bs[1] - 0.35, bs[2] + 1.22),
    new THREE.Vector3(0.0, (bs[1] + cowY) * 0.5, bs[2] + 1.58),
    new THREE.Vector3(0.0, cowY - 0.12, cowZ - 0.65),
  ]);
  items.push({ curve: vertL, radius: 0.08, hemiSign: 0, pulsePhase: 0.0, segments: 14 });
  items.push({ curve: vertR, radius: 0.08, hemiSign: 0, pulsePhase: 0.0, segments: 14 });
  items.push({ curve: basilar, radius: 0.105, hemiSign: 0, pulsePhase: 0.18, segments: 14 });

  // Anterior Communicating Artery (ACom)
  const acom = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.44, cowY + 0.16, cowZ + 0.72),
    new THREE.Vector3(0.0, cowY + 0.18, cowZ + 0.76),
    new THREE.Vector3(-0.44, cowY + 0.16, cowZ + 0.72),
  ]);
  items.push({ curve: acom, radius: 0.055, hemiSign: 0, pulsePhase: 0.45, segments: 8 });

  const lhSamples = sampleSurfacePoints(lhPialPositions, lhPialNormals, 2600);
  const rhSamples = sampleSurfacePoints(rhPialPositions, rhPialNormals, 2600);

  for (const hemi of ['lh', 'rh'] as const) {
    const sign = hemi === 'lh' ? 1 : -1;
    const samples = hemi === 'lh' ? lhSamples : rhSamples;

    // Internal Carotid Artery (ICA)
    const icaTop = new THREE.Vector3(sign * 0.92, cowY + 0.08, cowZ + 0.08);
    const ica = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 1.15, cowY - 2.15, cowZ - 0.12),
      new THREE.Vector3(sign * 0.98, cowY - 0.95, cowZ + 0.25),
      icaTop,
    ]);
    items.push({ curve: ica, radius: 0.10, hemiSign: sign * 0.2, pulsePhase: 0.1, segments: 14 });

    // Posterior Communicating Artery (PCom)
    const pcaMid = new THREE.Vector3(sign * 0.88, cowY - 0.10, cowZ - 0.82);
    const pcom = new THREE.CatmullRomCurve3([
      icaTop,
      new THREE.Vector3(sign * 0.92, cowY, cowZ - 0.35),
      pcaMid,
    ]);
    items.push({ curve: pcom, radius: 0.048, hemiSign: sign * 0.2, pulsePhase: 0.38, segments: 8 });

    // Anterior Cerebral Artery (ACA) sweeping through interhemispheric fissure over CC
    const aca = new THREE.CatmullRomCurve3([
      icaTop,
      new THREE.Vector3(sign * 0.44, cowY + 0.16, cowZ + 0.72),
      new THREE.Vector3(sign * 0.28, cowY + 1.35, cowZ + 2.45),
      new THREE.Vector3(sign * 0.24, cowY + 3.15, cowZ + 2.05),
      new THREE.Vector3(sign * 0.26, cowY + 4.35, cowZ - 0.25),
      new THREE.Vector3(sign * 0.28, cowY + 4.45, cowZ - 2.85),
    ]);
    items.push({ curve: aca, radius: 0.068, hemiSign: sign * 0.75, pulsePhase: 0.45, segments: 24 });

    // Posterior Cerebral Artery (PCA) wrapping around midbrain toward occipital pole
    const pcaSurfaceStart = snapToSurface(
      new THREE.Vector3(sign * 2.8, -1.6, -4.4),
      samples,
      0.08,
    );
    const pcaSurfaceMid = snapToSurface(
      new THREE.Vector3(sign * 2.5, -0.6, -6.2),
      samples,
      0.08,
    );
    const pcaSurfaceTip = snapToSurface(
      new THREE.Vector3(sign * 1.4, 0.4, -7.8),
      samples,
      0.07,
    );
    const pca = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, cowY - 0.12, cowZ - 0.65),
      pcaMid,
      new THREE.Vector3(sign * 1.55, cowY - 0.18, cowZ - 1.95),
      pcaSurfaceStart,
      pcaSurfaceMid,
      pcaSurfaceTip,
    ]);
    items.push({ curve: pca, radius: 0.068, hemiSign: sign * 0.85, pulsePhase: 0.42, segments: 26 });

    // Middle Cerebral Artery (MCA M1 -> Sylvian fissure -> surface bifurcation!)
    const ins = manifest.regionCentroids[hemi].insula ?? [sign * 4.2, -1.65, 1.65];
    const sylvianEntry = new THREE.Vector3(ins[0] * 0.82, ins[1] + 0.08, ins[2] + 0.15);
    const sylvianSurface = snapToSurface(
      new THREE.Vector3(sign * 6.3, ins[1] - 0.15, ins[2] + 0.35),
      samples,
      0.09,
    );
    const mcaTrunk = new THREE.CatmullRomCurve3([
      icaTop,
      new THREE.Vector3(sign * 2.05, cowY + 0.28, cowZ + 0.35),
      sylvianEntry,
      sylvianSurface,
    ]);
    items.push({ curve: mcaTrunk, radius: 0.086, hemiSign: sign, pulsePhase: 0.35, segments: 18 });

    // Organic pial arterial trees hugging the real lateral cortical surface!
    const pialBranches: { waypoints: [number, number, number][]; r: number; root: THREE.Vector3; phase: number }[] = [
      // Superior Frontal / Prefrontal branch
      {
        root: sylvianSurface,
        r: 0.048,
        phase: 0.65,
        waypoints: [
          [sign * 5.6, 0.8, 2.3],
          [sign * 4.8, 2.2, 3.8],
          [sign * 3.6, 3.6, 4.7],
        ],
      },
      // Orbitofrontal / Frontopolar sub-branch
      {
        root: sylvianSurface,
        r: 0.036,
        phase: 0.72,
        waypoints: [
          [sign * 5.4, 0.1, 3.1],
          [sign * 4.4, 0.6, 5.2],
          [sign * 2.8, 1.4, 6.7],
        ],
      },
      // Rolandic / Motor strip (Precentral) branch
      {
        root: sylvianSurface,
        r: 0.046,
        phase: 0.68,
        waypoints: [
          [sign * 5.8, 1.4, 0.7],
          [sign * 5.0, 3.2, 0.2],
          [sign * 3.5, 4.9, -0.5],
        ],
      },
      // Postcentral / Sensory strip branch
      {
        root: sylvianSurface,
        r: 0.040,
        phase: 0.74,
        waypoints: [
          [sign * 5.9, 1.2, -0.7],
          [sign * 5.2, 3.0, -1.4],
          [sign * 3.6, 4.8, -2.0],
        ],
      },
      // Posterior Sylvian / Angular-Parietal branch
      {
        root: sylvianSurface,
        r: 0.048,
        phase: 0.70,
        waypoints: [
          [sign * 6.0, 0.5, -0.9],
          [sign * 5.5, 1.7, -2.9],
          [sign * 4.3, 3.1, -4.6],
          [sign * 2.8, 3.9, -5.8],
        ],
      },
      // Lateral Temporal branch
      {
        root: sylvianSurface,
        r: 0.042,
        phase: 0.75,
        waypoints: [
          [sign * 6.1, -0.9, 0.2],
          [sign * 5.9, -1.4, -1.8],
          [sign * 5.0, -1.1, -3.9],
        ],
      },
      // Inferior Temporal / Occipital anastomotic twig
      {
        root: pcaSurfaceMid,
        r: 0.036,
        phase: 0.85,
        waypoints: [
          [sign * 4.2, -1.3, -5.6],
          [sign * 4.8, -0.4, -4.8],
          [sign * 4.1, 1.1, -5.9],
        ],
      },
    ];

    for (const br of pialBranches) {
      const snapped: THREE.Vector3[] = [br.root.clone()];
      for (const wp of br.waypoints) {
        snapped.push(snapToSurface(new THREE.Vector3(wp[0], wp[1], wp[2]), samples, 0.08));
      }
      const mainCurve = new THREE.CatmullRomCurve3(snapped);
      items.push({
        curve: mainCurve,
        radius: br.r,
        hemiSign: sign,
        pulsePhase: br.phase,
        segments: 20,
      });

      // Add delicate bifurcating secondary twig off mid-branch for organic realism
      const midAnchor = mainCurve.getPoint(0.45);
      const twigTarget = midAnchor
        .clone()
        .add(new THREE.Vector3(0, 0.95, -0.95));
      const twigEnd = snapToSurface(twigTarget, samples, 0.075);
      const twigMid = snapToSurface(
        midAnchor.clone().lerp(twigEnd, 0.52).add(new THREE.Vector3(0, 0.25, 0.15)),
        samples,
        0.075,
      );
      items.push({
        curve: new THREE.CatmullRomCurve3([midAnchor, twigMid, twigEnd]),
        radius: br.r * 0.56,
        hemiSign: sign,
        pulsePhase: br.phase + 0.18,
        segments: 12,
      });
    }
  }

  const geometry = mergeArterialTubes(items);
  const material = new THREE.ShaderMaterial({
    vertexShader: VASC_VERTEX_SHADER,
    fragmentShader: VASC_FRAGMENT_SHADER,
    uniforms: {
      uExplode: { value: 0 },
      uTime: { value: 0 },
      uRenderMode: { value: 0 },
      uFade: { value: 0 },
      uInflateFade: { value: 1 },
      uClipPlanes: { value: new THREE.Vector3(999, 999, 999) },
      uClipEnabled: { value: new THREE.Vector3(0, 0, 0) },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'arterial_tree';
  mesh.renderOrder = 7;
  group.add(mesh);

  return {
    group,
    setClip(planes: THREE.Vector3, enabled: THREE.Vector3) {
      material.uniforms.uClipPlanes.value.copy(planes);
      material.uniforms.uClipEnabled.value.copy(enabled);
    },
    update(time, renderMode, fade, explode, inflate) {
      const inflateFade = Math.max(0.0, 1.0 - THREE.MathUtils.smoothstep(inflate, 0.08, 0.55));
      material.uniforms.uTime.value = time;
      material.uniforms.uRenderMode.value = renderMode;
      material.uniforms.uFade.value = fade;
      material.uniforms.uExplode.value = explode;
      material.uniforms.uInflateFade.value = inflateFade;
      group.visible = fade > 0.01 && inflateFade > 0.01;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
